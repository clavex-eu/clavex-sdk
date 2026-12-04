import type { TrustMarkType } from "./types.js";
/** Actual repository response, normalized to the compatible SDK model. */
export interface TrustMarkTypeWire {
 TrustMarkID: string; Name: string; Description?: string; LogoURI?: string;
 RefURI?: string; LifetimeSecs?: number; CreatedAt: string;
}
export function normalizeTrustMarkType(wire: TrustMarkType | TrustMarkTypeWire): TrustMarkType {
 if (!("TrustMarkID" in wire)) return wire;
 return {trust_mark_id:wire.TrustMarkID,name:wire.Name,description:wire.Description,
 logo_uri:wire.LogoURI,ref_uri:wire.RefURI,lifetime_seconds:wire.LifetimeSecs,created_at:wire.CreatedAt};
}
