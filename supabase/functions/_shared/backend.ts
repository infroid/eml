import {claimsAfterVerification, Json, object, SafeError, safeCodes, string} from './security.ts';
export interface Config {
  url:string; publishableKey:string; serviceKey:string; ticketSecret:string; phonePepper:string;
  rpId:string; origins:string[]; authEnabled:boolean; deliveryEnabled:boolean;
  twilioSid:string; twilioToken:string; twilioFrom:string; twilioTemplate:string;
}
export function config(env: (key:string)=>string|undefined = Deno.env.get): Config {
  const get=(k:string)=>env(k)??'';
  return {url:get('SUPABASE_URL').replace(/\/$/,''),publishableKey:get('SUPABASE_ANON_KEY'),serviceKey:get('SUPABASE_SERVICE_ROLE_KEY'),ticketSecret:get('EML_SETUP_TICKET_SECRET'),phonePepper:get('EML_PHONE_DIGEST_SECRET'),rpId:get('EML_WEBAUTHN_RP_ID'),origins:get('EML_WEBAUTHN_ORIGINS').split(',').filter(Boolean),authEnabled:get('EML_AUTH_ENABLED')==='true',deliveryEnabled:get('EML_WHATSAPP_DELIVERY_ENABLED')==='true',twilioSid:get('TWILIO_ACCOUNT_SID'),twilioToken:get('TWILIO_AUTH_TOKEN'),twilioFrom:get('TWILIO_WHATSAPP_FROM'),twilioTemplate:get('TWILIO_AUTH_CONTENT_SID')};
}
export interface Actor {id:string; sessionId:string; token:string; oauth:boolean; user:Json}
export class Backend {
  constructor(public settings:Config, public fetcher:typeof fetch=fetch) {}
  gate(passkey=false):void {
    const c=this.settings;
    if (!c.authEnabled || !c.url || !c.publishableKey || !c.serviceKey || (passkey && (!c.rpId || c.origins.length===0))) throw new SafeError('GATE_UNRESOLVED',503);
  }
  async auth(path:string, token:string|undefined, body?:Json, method?:string):Promise<Json> {
    this.gate();
    const res=await this.fetcher(`${this.settings.url}/auth/v1/${path}`,{method:method??(body?'POST':'GET'),headers:{apikey:this.settings.publishableKey,...(token?{Authorization:`Bearer ${token}`}:{ }), 'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw new SafeError(res.status===401||res.status===403?'AUTH_REQUIRED':'SETUP_REQUIRED',res.status===401?401:400);
    if (res.status===204) return {};
    return object(await res.json());
  }
  async actor(request:Request):Promise<Actor> {
    const bearer=request.headers.get('authorization')??'';
    if (!/^Bearer [^\s]+$/.test(bearer)) throw new SafeError('AUTH_REQUIRED',401);
    const token=bearer.slice(7);
    const user=await this.auth('user',token);
    const id=string(user.id);
    const claims=claimsAfterVerification(token,id);
    const actor={id,sessionId:claims.sessionId,oauth:claims.oauth,token,user};
    await this.rpc('session',actor);
    return actor;
  }
  async rpc(command:string,actor:Pick<Actor,'id'|'sessionId'>,payload:Json={}):Promise<Json> {
    return object(await this.call('eml_auth_command',{p_command:command,p_actor:actor.id,p_session:actor.sessionId,p_payload:payload}));
  }
  async call(name:string,body:Json):Promise<unknown> {
    const res=await this.fetcher(`${this.settings.url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:this.settings.serviceKey,Authorization:`Bearer ${this.settings.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    const result=await res.json();
    if (!res.ok) {
      const message=typeof result?.message==='string'?result.message:'';
      throw new SafeError(safeCodes.has(message)?message:'TEMPORARILY_UNAVAILABLE',message==='AUTH_REQUIRED'?401:400);
    }
    return result;
  }
  async target(actor:Actor,listing:string,revision:number):Promise<void> {
    if (!await this.call('assert_listing_proof_target',{p_actor:actor.id,p_listing:listing,p_revision:revision})) throw new SafeError('FORBIDDEN_OR_NOT_FOUND',403);
  }
}
