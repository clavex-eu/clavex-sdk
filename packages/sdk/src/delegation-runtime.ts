/** Private Clavex delegation profile. No admin authentication or token storage. */
export const delegationSubjectTokenType="urn:clavex:params:oauth:token-type:delegation";
export type ProofFactory=(method:string,endpoint:string,parent:string,nonce:string)=>Promise<string>;
export type ClientAuthentication=(endpoint:string)=>Promise<Record<string,string>>;
export interface DelegationIntent {intent_id:string;consent_uri:string;expires_at:string;grant_id?:string;}
export interface DelegationIntentStatus {intent_id:string;grant_id:string|null;}
export interface DelegationGrant {profile_version:number;consent_id?:string;source_authorization:string;id:string;binding_id:string;version:number;source_jkt?:string;subject:string;scope:string;expires_at:string;authority_mode:"fresh_parent";authorization_basis:"user_consent";}
export interface DelegationAssertion {delegation_assertion:string;token_type:string;expires_in:number;delegation_id:string;}
export interface DelegationTokens {access_token:string;refresh_token?:string;token_type:string;issued_token_type?:string;expires_in:number;scope:string;}
export class DelegationRuntimeError extends Error {constructor(readonly status:number,readonly code:string){super(`Delegation HTTP ${status}: ${code}`);}}
export class DelegationRuntime {
 private nonce="";private readonly issuer:string;
 constructor(issuer:string,private readonly fetchImpl:typeof fetch=globalThis.fetch){const u=new URL(issuer);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash)throw new Error("canonical HTTPS issuer required");this.issuer=issuer.replace(/\/+$/,"");this.fetchImpl=fetchImpl.bind(globalThis);}
 private async post<T>(path:string,fields:Record<string,string>,parent:string,proof?:ProofFactory,auth?:ClientAuthentication):Promise<T>{
  const endpoint=this.issuer+path;
  for(let attempt=0;attempt<2;attempt++){
   const form={...fields};if(auth){for(const [key,value] of Object.entries(await auth(endpoint))){if(!["client_id","client_assertion","client_assertion_type"].includes(key))throw new Error("unsupported client authentication");if(form[key]&&form[key]!==value)throw new Error("conflicting client authentication");form[key]=value;}}
   const headers:Record<string,string>={"Content-Type":"application/x-www-form-urlencoded"};if(proof)headers.DPoP=await proof("POST",endpoint,parent,this.nonce);
   // Never follow redirects with assertions, nor retry unknown commit outcomes.
   let res:Response;try{res=await this.fetchImpl(endpoint,{method:"POST",headers,body:new URLSearchParams(form),redirect:"manual",credentials:"omit",cache:"no-store"});}catch{throw new DelegationRuntimeError(0,"transport_error");}
   const text=await res.text();if(text.length>65536)throw new Error("oversized delegation response");
   let body:unknown;try{body=text?JSON.parse(text):undefined;}catch{throw new DelegationRuntimeError(res.status,"invalid_response");}
   if(res.status>=400){const code=(body as {error?:string}|undefined)?.error;
    if(res.status===400&&code==="use_dpop_nonce"&&proof&&attempt===0&&res.headers.get("DPoP-Nonce")){this.nonce=res.headers.get("DPoP-Nonce")!;continue;}
    throw new DelegationRuntimeError(res.status,typeof code==="string"?code:"request_rejected");}
   if(res.status<200||res.status>=300)throw new DelegationRuntimeError(res.status,"unexpected_status");return body as T;
  }throw new Error("nonce retry exhausted");
 }
 intent(client:string,binding:string,parent:string,scope:string,duration:number,proof?:ProofFactory,auth?:ClientAuthentication):Promise<DelegationIntent>{return this.post("/delegation/intents",{client_id:client,binding_id:binding,parent_token:parent,scope,duration_seconds:String(duration)},parent,proof,auth);}
 intentStatus(client:string,id:string,parent:string,proof?:ProofFactory,auth?:ClientAuthentication):Promise<DelegationIntentStatus>{return this.post(`/delegation/intents/${encodeURIComponent(id)}/status`,{client_id:client,parent_token:parent},parent,proof,auth);}
 grantStatus(client:string,id:string,parent:string,proof?:ProofFactory,auth?:ClientAuthentication):Promise<DelegationGrant>{return this.post(`/delegation/grants/${encodeURIComponent(id)}/status`,{client_id:client,parent_token:parent},parent,proof,auth);}
 issue(client:string,binding:string,grant:string,parent:string,scope:string,proof?:ProofFactory,auth?:ClientAuthentication):Promise<DelegationAssertion>{return this.post("/delegation/assertions",{client_id:client,binding_id:binding,grant_id:grant,parent_token:parent,scope},parent,proof,auth);}
 revoke(client:string,binding:string,grant:string,parent:string,kind:"grant"|"consent"|"proof",proofID:string,proof?:ProofFactory,auth?:ClientAuthentication):Promise<void>{return this.post("/delegation/revoke",{client_id:client,binding_id:binding,grant_id:grant,parent_token:parent,kind,proof_id:proofID},parent,proof,auth);}
 redeem(client:string,assertion:string,audience:string,scope:string,auth?:ClientAuthentication):Promise<DelegationTokens>{return this.post("/token",{grant_type:"urn:ietf:params:oauth:grant-type:token-exchange",subject_token_type:delegationSubjectTokenType,subject_token:assertion,client_id:client,audience,scope},"",undefined,auth);}
 token(form:Record<string,string>,proof:ProofFactory):Promise<DelegationTokens>{if(!["authorization_code","refresh_token"].includes(form.grant_type??""))throw new Error("only ordinary code/refresh grants supported");return this.post("/token",form,"",proof);}
}
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
export async function createDelegationKey(c:Crypto=globalThis.crypto):Promise<CryptoKeyPair>{return c.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);}
/** Non-exportable limits key extraction, NOT signing by injected origin scripts. */
export async function delegationDPoP(keys:CryptoKeyPair,c:Crypto=globalThis.crypto):Promise<{jkt:string;proof:ProofFactory}>{
 if(keys.privateKey.algorithm.name!=="ECDSA"||(keys.privateKey.algorithm as EcKeyAlgorithm).namedCurve!=="P-256")throw new Error("ES256 key required");
 const key=await c.subtle.exportKey("jwk",keys.publicKey);const jwk={crv:key.crv,kty:key.kty,x:key.x,y:key.y};
 const encode=(v:unknown)=>b64(new TextEncoder().encode(JSON.stringify(v)));
 const jkt=b64(new Uint8Array(await c.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(jwk)))));
 const proof:ProofFactory=async(method,endpoint,parent,nonce)=>{const u=new URL(endpoint);u.search="";u.hash="";
  const payload:Record<string,unknown>={jti:c.randomUUID(),iat:Math.floor(Date.now()/1000),htm:method,htu:u.href};if(nonce)payload.nonce=nonce;if(parent)payload.ath=b64(new Uint8Array(await c.subtle.digest("SHA-256",new TextEncoder().encode(parent))));
  const data=encode({typ:"dpop+jwt",alg:"ES256",jwk})+"."+encode(payload);const sig=await c.subtle.sign({name:"ECDSA",hash:"SHA-256"},keys.privateKey,new TextEncoder().encode(data));return data+"."+b64(new Uint8Array(sig));
 };return {jkt,proof};
}
