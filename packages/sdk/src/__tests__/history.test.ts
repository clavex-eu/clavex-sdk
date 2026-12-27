import { it, expect, jest } from "@jest/globals";
import { ClavexClient } from "../index.js";
it("validates the history report and preserves HTTP errors",async()=>{
 const fetch=jest.fn<typeof globalThis.fetch>();
 const c=new ClavexClient("https://lab.invalid",{token:"synthetic",fetch});
 const read=()=>c.compliance.scoreHistoryReport("o");
 const report={org_id:"o",count:0,points:[]};
 for(const body of [report,{...report,count:1,points:[{score:0,computed_at:"2026-01-01T00:00:00Z"}]}]){
   fetch.mockResolvedValueOnce(Response.json(body));
   await expect(read()).resolves.toEqual(body);
 }
 for(const body of [{...report,count:1},{...report,org_id:"x"}]){
   fetch.mockResolvedValueOnce(Response.json(body));
   await expect(read()).rejects.toThrow("Invalid score history report");
 }
 fetch.mockResolvedValueOnce(Response.json({message:"unavailable"},{status:503}));
 await expect(read()).rejects.toMatchObject({status:503});
});
