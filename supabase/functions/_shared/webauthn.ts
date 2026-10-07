import {verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON} from '@simplewebauthn/server';
import {assertSignedUv, b64, Json, SafeError, string, unb64} from './security.ts';
import type {Config} from './backend.ts';
export async function registration(credential:Json,challenge:string,c:Config) {
  const result=await verifyRegistrationResponse({response:credential as unknown as RegistrationResponseJSON,expectedChallenge:challenge,expectedOrigin:c.origins,expectedRPID:c.rpId,requireUserVerification:true});
  if (!result.verified || !result.registrationInfo || !result.registrationInfo.userVerified) throw new SafeError('PROOF_REQUIRED');
  const key=result.registrationInfo.credential;
  return {credential_id:key.id,public_key:b64(key.publicKey),counter:key.counter};
}
export async function assertion(credential:Json,challenge:string,key:Json,c:Config):Promise<number> {
  assertSignedUv(credential);
  if (credential.id!==key.credential_id) throw new SafeError('PROOF_MISMATCH');
  const result=await verifyAuthenticationResponse({response:credential as unknown as AuthenticationResponseJSON,expectedChallenge:challenge,expectedOrigin:c.origins,expectedRPID:c.rpId,credential:{id:string(key.credential_id),publicKey:unb64(string(key.public_key)),counter:Number(key.counter)},requireUserVerification:true});
  if (!result.verified || !result.authenticationInfo.userVerified) throw new SafeError('PROOF_REQUIRED');
  return result.authenticationInfo.newCounter;
}
