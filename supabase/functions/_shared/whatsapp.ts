import type {Config} from './backend.ts';
export type Delivery={state:'accepted'|'failed'|'unknown';provider_ref?:string};
export async function sendWhatsApp(c:Config,target:string,otp:string,fetcher:typeof fetch=fetch):Promise<Delivery> {
  if(!c.deliveryEnabled||!/^AC[0-9a-f]{32}$/i.test(c.twilioSid)||!c.twilioToken||!/^whatsapp:\+[1-9][0-9]{7,14}$/.test(c.twilioFrom)||!/^HX[0-9a-f]{32}$/i.test(c.twilioTemplate)) return {state:'failed'};
  try {
    const result=await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${c.twilioSid}/Messages.json`,{method:'POST',headers:{Authorization:`Basic ${btoa(c.twilioSid+':'+c.twilioToken)}`,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({From:c.twilioFrom,To:`whatsapp:${target}`,ContentSid:c.twilioTemplate,ContentVariables:JSON.stringify({'1':otp})}),signal:AbortSignal.timeout(6000)});
    if(result.status>=500||result.status===429) return {state:'unknown'};
    if(!result.ok) return {state:'failed'};
    const body=await result.json();
    if(typeof body.sid!=='string'||!/^SM[0-9a-f]{32}$/i.test(body.sid)) return {state:'unknown'};
    return {state:'accepted',provider_ref:body.sid};
  } catch { return {state:'unknown'}; }
}
