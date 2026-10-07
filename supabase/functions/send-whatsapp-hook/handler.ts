import {Webhook} from 'standardwebhooks';
import {Backend} from '../_shared/backend.ts';
import {digestPhone,failure,object,phone,response,SafeError,string,verifyTicket} from '../_shared/security.ts';
import {sendWhatsApp} from '../_shared/whatsapp.ts';
export function handler(backend:Backend,hookSecret:string) {
  return async(request:Request):Promise<Response>=>{
    try {
      if(request.method!=='POST') return response({error:{code:'VALIDATION_FAILED'}},405);
      backend.gate();
      if(!hookSecret) throw new SafeError('GATE_UNRESOLVED',503);
      const raw=await request.text();
      if(raw.length>64000) throw new SafeError('VALIDATION_FAILED');
      let verified:unknown;
      try { verified=new Webhook(hookSecret.replace(/^v1,/, '')).verify(raw,Object.fromEntries(request.headers)); }
      catch { throw new SafeError('AUTH_REQUIRED',401); }
      const event=object(verified),user=object(event.user),sms=object(event.sms);
      const target=phone('+'+string(sms.phone).replace(/^\+/,''));
      const otp=string(sms.otp);
      if(!/^[0-9]{6}$/.test(otp)) throw new SafeError('VALIDATION_FAILED');
      const ticket=await verifyTicket(string(object(user.user_metadata).eml_setup_ticket),backend.settings.ticketSecret);
      const phoneDigest=await digestPhone(target,backend.settings.phonePepper);
      if(ticket.account_id!==user.id||ticket.phone_digest!==phoneDigest) throw new SafeError('PROOF_MISMATCH');
      const actor={id:string(ticket.account_id),sessionId:string(ticket.session_id)};
      const intentId=string(ticket.intent_id);
      const claim=await backend.rpc('setup_claim',actor,{intent_id:intentId,phone_digest:phoneDigest,hook_event:string(request.headers.get('webhook-id'))});
      if(claim.send!==true) return response({});
      const delivery=await sendWhatsApp(backend.settings,target,otp,backend.fetcher);
      await backend.rpc('setup_outcome',actor,{intent_id:intentId,...delivery});
      if(delivery.state!=='accepted') throw new SafeError(delivery.state==='unknown'?'DELIVERY_UNKNOWN':'TEMPORARILY_UNAVAILABLE',503);
      return response({});
    } catch(error) { return failure(error); }
  };
}
