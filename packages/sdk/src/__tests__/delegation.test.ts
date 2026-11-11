import {describe,it,expect,jest} from '@jest/globals';
import {webcrypto} from 'node:crypto';
import {DelegationRuntime,createDelegationKey,delegationDPoP} from '../delegation-runtime.js';
describe('Delegation runtime',()=>{
 it('retries only an explicit nonce challenge with a fresh proof, no admin cookie/header',async()=>{
  const nonces:string[]=[];const proofs:string[]=[];
  const f=jest.fn<typeof fetch>(async(_url,init)=>{expect(init?.credentials).toBe('omit');expect(init?.redirect).toBe('manual');expect((init?.headers as Record<string,string>)?.Authorization).toBeUndefined();proofs.push((init?.headers as Record<string,string>).DPoP!);return proofs.length===1?new Response('{"error":"use_dpop_nonce"}',{status:400,headers:{'DPoP-Nonce':'challenge'}}):new Response('{"delegation_assertion":"done"}');});
  const r=new DelegationRuntime('https://issuer.example/a',f);
  const out=await r.issue('a','p','h','parent','read',async(_m,_u,_p,n)=>{nonces.push(n);return 'proof-'+nonces.length;});expect(out.delegation_assertion).toBe('done');expect(nonces).toEqual(['','challenge']);expect(new Set(proofs).size).toBe(2);
 });
 it('does not retry unknown commit outcomes, 5xx or redirects',async()=>{
  for(const code of [503,302]){const f=jest.fn<typeof fetch>(async()=>new Response('{"error":"use_dpop_nonce"}',{status:code,headers:{'DPoP-Nonce':'n'}}));const r=new DelegationRuntime('https://issuer.example/a',f);await expect(r.issue('a','p','h','parent','read',async()=> 'proof')).rejects.toThrow();expect(f).toHaveBeenCalledTimes(1);}
  const f=jest.fn<typeof fetch>(async()=>{throw new Error('do not disclose transport details');});await expect(new DelegationRuntime('https://issuer.example/a',f).issue('a','p','h','p','read')).rejects.toThrow('transport_error');expect(f).toHaveBeenCalledTimes(1);
 });
 it('uses a non-exportable WebCrypto key, exact ATH/HTU and fresh signed JTI',async()=>{
  const crypto=webcrypto as unknown as Crypto;const key=await createDelegationKey(crypto);expect(key.privateKey.extractable).toBe(false);await expect(crypto.subtle.exportKey('jwk',key.privateKey)).rejects.toThrow();const d=await delegationDPoP(key,crypto);expect(d.jkt).toHaveLength(43);
  const raw=await d.proof('POST','https://issuer.example/a?ignore=query','parent','nonce');const [head,body,sig]=raw.split('.') as [string,string,string];const claims=JSON.parse(Buffer.from(body,'base64url').toString());expect(claims.htu).toBe('https://issuer.example/a');expect(claims.htm).toBe('POST');expect(claims.nonce).toBe('nonce');expect(claims.ath).toHaveLength(43);expect(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key.publicKey,Buffer.from(sig,'base64url'),Buffer.from(head+'.'+body))).toBe(true);const next=await d.proof('POST','https://issuer.example/a','parent','nonce');expect(JSON.parse(Buffer.from(next.split('.')[1]!,'base64url').toString()).jti).not.toBe(claims.jti);
 });
});
