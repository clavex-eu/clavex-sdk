import {describe,it,expect,jest} from '@jest/globals';
import {HttpClient,AuthMigrationError,AuthConfigurationError,ClavexError} from '../client.js';
describe('Explicit management authentication',()=>{
 it('rejects manual login without sending or reflecting credentials',async()=>{
  const fetch=jest.fn<typeof globalThis.fetch>();const c=new HttpClient('https://issuer.example',{fetch,token:'existing'});
  const error=await c.login({email:'private@example.invalid',password:'private-password'}).catch(e=>e);
  expect(error).toBeInstanceOf(AuthMigrationError);expect(error.message).not.toContain('private-password');expect(fetch).not.toHaveBeenCalled();
 });
 it('rejects mixed credentials and never mutates global fetch',()=>{
  const before=globalThis.fetch;expect(()=>new HttpClient('https://issuer.example',{token:'a',apiKey:'b'})).toThrow(AuthConfigurationError);expect(globalThis.fetch).toBe(before);
 });
 it('uses only X-API-Key, suppresses ambient cookies and redirects, and redacts errors',async()=>{
  const fetch=jest.fn<typeof globalThis.fetch>(async(_url,init)=>{
   expect((init!.headers as Record<string,string>)['X-API-Key']).toBe('private-api-key');expect((init!.headers as Record<string,string>).Authorization).toBeUndefined();
   expect(init!.credentials).toBe('omit');expect(init!.redirect).toBe('manual');return new Response('{"error":"private-api-key"}',{status:401,headers:{'Content-Type':'application/json'}});
  });
  const c=new HttpClient('https://issuer.example',{apiKey:'private-api-key',fetch});const error=await c.get('/api/v1/test').catch(e=>e);
  expect(error).toBeInstanceOf(ClavexError);if(!(error instanceof ClavexError))throw new Error('unexpected error');expect(error.message).not.toContain('private-api-key');expect(JSON.stringify(error.body)).not.toContain('private-api-key');expect(fetch).toHaveBeenCalledTimes(1);
 });
 it('rejects unauthorized credentials without login fallback',async()=>{
  const fetch=jest.fn<typeof globalThis.fetch>(async()=>new Response('{}',{status:403,headers:{'Content-Type':'application/json'}}));await expect(new HttpClient('https://issuer.example',{token:'invalid',fetch}).get('/api/v1/test')).rejects.toBeInstanceOf(ClavexError);expect(fetch).toHaveBeenCalledTimes(1);
 });
});
