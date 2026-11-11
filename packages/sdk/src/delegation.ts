import { HttpClient } from "./client.js";
export interface DelegationSpec {
 source_profile?: "public_dpop"; source_client:string;actor_client:string;resource:string;scopes:string[];expires_at:string;
 max_token_ttl_seconds:number;proof_ttl_seconds:number;max_grant_ttl_seconds:number;require_mfa:boolean;allowed_acr?:string[];
 authority_mode:"fresh_parent";authorization_basis:"user_consent";reactivate_relation?:boolean;
}
export interface DelegationBinding {id:string;trust_id:string;source_org:string;target_org:string;version:number;epoch:string;spec:DelegationSpec;approved_a:boolean;approved_b:boolean;revoked:boolean;trust_active:boolean;}
export interface DelegationProfileStatus {configured_gate_valid:boolean;epoch?:string;not_before?:string;authority_modes?:string[];authorization_bases?:string[];}
export class DelegationService {
 constructor(private readonly c:HttpClient){}
 propose(sourceOrg:string,trust:string,spec:DelegationSpec):Promise<DelegationBinding>{return this.c.post(this.c.orgPath(sourceOrg,"/delegation-bindings"),{trust_id:trust,spec});}
 get(org:string,id:string):Promise<DelegationBinding>{return this.c.get(this.c.orgPath(org,`/delegation-bindings/${encodeURIComponent(id)}`));}
 list(org:string):Promise<DelegationBinding[]>{return this.c.get(this.c.orgPath(org,"/delegation-bindings"));}
 change(org:string,id:string,version:number,action:"update"|"reactivate"|"approve"|"revoke",spec?:DelegationSpec):Promise<DelegationBinding>{
  if(!Number.isSafeInteger(version)||version<1)throw new Error("binding version required");
  if(!["update","reactivate","approve","revoke"].includes(action))throw new Error("unsupported binding action");
  return this.c.request("POST",this.c.orgPath(org,`/delegation-bindings/${encodeURIComponent(id)}/${action}`),spec,true,{"If-Match":`"${version}"`});
 }
 status(org:string):Promise<DelegationProfileStatus>{return this.c.get(this.c.orgPath(org,"/delegation-status"));}
}
