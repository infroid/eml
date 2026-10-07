import {Backend, type Actor} from '../_shared/backend.ts';
import {assertion,registration} from '../_shared/webauthn.ts';
import {b64,digestPhone,failure,Json,object,phone,response,SafeError,signTicket,string,unb64,uuid} from '../_shared/security.ts';

function oauth(actor:Actor):void { if(!actor.oauth) throw new SafeError('AUTH_REQUIRED',401); }
function revision(value:unknown):number {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1) throw new SafeError('VALIDATION_FAILED');
  return value;
}
async function responseHash(credential:Json):Promise<string> {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(credential)))));
}
async function discardIssuedSession(backend:Backend,result:Json,original:Actor):Promise<void> {
  if(typeof result.access_token!=='string') return;
  const claims=object(JSON.parse(new TextDecoder().decode(unb64(result.access_token.split('.')[1]))));
  if(claims.session_id!==original.sessionId) {
    try { await backend.auth('logout?scope=local',result.access_token,{},'POST'); } catch { /* Tokens are never returned or persisted if revocation is temporarily unavailable. */ }
  }
}
export function handler(backend:Backend) {
  return async (request:Request):Promise<Response>=>{
    try {
      if(request.method!=='POST') return response({error:{code:'VALIDATION_FAILED'}},405);
      const raw=await request.text();
      if(raw.length>64000) throw new SafeError('VALIDATION_FAILED');
      const body=object(JSON.parse(raw));
      const operation=string(body.operation);
      backend.gate(operation.startsWith('passkey_')||operation.startsWith('action_'));
      const actor=await backend.actor(request);
      if(operation==='session') return response(await backend.rpc('session',actor));
      if(operation==='setup_begin') {
        oauth(actor);
        const target=phone(body.phone);
        const purpose=string(body.purpose);
        if(!['signup','new_device'].includes(purpose)) throw new SafeError('VALIDATION_FAILED');
        const phoneDigest=await digestPhone(target,backend.settings.phonePepper);
        const intent=await backend.rpc('setup_reserve',actor,{phone:target,phone_digest:phoneDigest,purpose,idempotency_key:uuid(body.idempotency_key)});
        if(intent.is_new===true) {
          try {
            const ticket=await signTicket({intent_id:intent.id,account_id:actor.id,session_id:actor.sessionId,phone_digest:phoneDigest,purpose,expires_at:intent.expires_at},backend.settings.ticketSecret);
            if('+'+String(actor.user.phone??'').replace(/^\+/,'')===target) {
              await backend.auth('user',actor.token,{data:{eml_setup_ticket:ticket}},'PUT');
              await backend.auth('otp',undefined,{phone:target,create_user:false,channel:'sms'});
            } else {
              await backend.auth('user',actor.token,{phone:target,data:{eml_setup_ticket:ticket},channel:'sms'},'PUT');
            }
          } catch {
            await backend.rpc('setup_outcome',actor,{intent_id:intent.id,state:'unknown'});
          }
        }
        const current=await backend.rpc('setup_read',actor,{intent_id:intent.id});
        return response({intent_id:current.id,state:current.state,remaining:intent.remaining??null,reset_at:intent.reset_at??null});
      }
      if(operation==='setup_verify') {
        oauth(actor);
        const intentId=uuid(body.intent_id);
        const otp=string(body.otp);
        if(!/^[0-9]{6}$/.test(otp)) throw new SafeError('VALIDATION_FAILED');
        const current=await backend.rpc('setup_read',actor,{intent_id:intentId});
        if(current.state==='verified') return response({phone_verified:true});
        await backend.rpc('setup_verify_claim',actor,{intent_id:intentId});
        const type='+'+String(actor.user.phone??'').replace(/^\+/,'')===current.phone_e164?'sms':'phone_change';
        const verified=await backend.auth('verify',actor.token,{phone:current.phone_e164,token:otp,type});
        if(object(verified.user).id!==actor.id) {
          await discardIssuedSession(backend,verified,actor);
          throw new SafeError('PROOF_MISMATCH');
        }
        await discardIssuedSession(backend,verified,actor);
        await backend.rpc('setup_complete',actor,{intent_id:intentId});
        return response({phone_verified:true});
      }
      if(operation==='passkey_enroll_begin'||operation==='action_begin') {
        const enroll=operation==='passkey_enroll_begin';
        if(enroll) oauth(actor);
        let listing:string|undefined; let rev:number|undefined;
        if(!enroll) {
          if(body.action!=='submit_listing_revision') throw new SafeError('VALIDATION_FAILED');
          listing=uuid(body.listing_id); rev=revision(body.revision);
          await backend.target(actor,listing,rev);
        }
        const ceremony=await backend.auth(`passkeys/${enroll?'registration':'authentication'}/options`,enroll?actor.token:undefined,{});
        const options=object(ceremony.options);
        if(enroll) options.authenticatorSelection={...object(options.authenticatorSelection??{}),userVerification:'required',residentKey:'required'};
        else options.userVerification='required';
        const intent=await backend.rpc('passkey_begin',actor,{kind:enroll?'enroll':'action',action:enroll?null:'submit_listing_revision',listing_id:listing??null,revision:rev??null,challenge_id:uuid(ceremony.challenge_id),challenge:string(options.challenge),expires_at:new Date(Number(ceremony.expires_at)*1000).toISOString()});
        return response({intent_id:intent.id,options,expires_at:intent.expires_at});
      }
      if(operation==='passkey_enroll_finish'||operation==='action_finish') {
        const enroll=operation==='passkey_enroll_finish';
        if(enroll) oauth(actor);
        const intentId=uuid(body.intent_id), credential=object(body.credential);
        const pending=await backend.rpc('passkey_read',actor,{intent_id:intentId});
        if(pending.kind!==(enroll?'enroll':'action')) throw new SafeError('PROOF_MISMATCH');
        if(!enroll) await backend.target(actor,string(pending.listing_id),revision(pending.revision));
        const intent=await backend.rpc('passkey_claim',actor,{intent_id:intentId,response_hash:await responseHash(credential)});
        if(intent.state==='verified') {
          if(enroll) return response({passkey_enrolled:true});
          const proof=object(intent.proof);
          if(proof.consumed_at!==null||Date.parse(string(proof.expires_at))<=Date.now()) throw new SafeError('PROOF_EXPIRED');
          return response({proof_id:proof.id,expires_at:proof.expires_at});
        }
        if(enroll) {
          const verifiedKey=await registration(credential,string(intent.challenge),backend.settings);
          const registered=await backend.auth('passkeys/registration/verify',actor.token,{challenge_id:intent.challenge_id,credential});
          await backend.rpc('passkey_complete',actor,{intent_id:intentId,...verifiedKey,auth_passkey_id:uuid(registered.id)});
          return response({passkey_enrolled:true});
        }
        const key=await backend.rpc('passkey_credential',actor,{intent_id:intentId,credential_id:string(credential.id)});
        const newCounter=await assertion(credential,string(intent.challenge),key,backend.settings);
        const verified=await backend.auth('passkeys/authentication/verify',undefined,{challenge_id:intent.challenge_id,credential});
        await discardIssuedSession(backend,verified,actor);
        if(object(verified.user).id!==actor.id) throw new SafeError('PROOF_MISMATCH');
        const done=await backend.rpc('passkey_complete',actor,{intent_id:intentId,credential_id:key.credential_id,old_counter:key.counter,new_counter:newCounter});
        const proof=object(done.proof);
        return response({proof_id:proof.id,expires_at:proof.expires_at});
      }
      throw new SafeError('VALIDATION_FAILED');
    } catch(error) { return failure(error); }
  };
}
