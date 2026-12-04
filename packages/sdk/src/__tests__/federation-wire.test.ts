import {describe, test, expect} from "@jest/globals";
import { normalizeTrustMarkType } from "../federation-wire.js";
describe("actual Trust Mark record compatibility", () => {
 test("normalizes repository field names", () => {
  expect(normalizeTrustMarkType({TrustMarkID:"https://mark.invalid",Name:"Member",LifetimeSecs:60,CreatedAt:"2030-01-01T00:00:00Z"})).toMatchObject({trust_mark_id:"https://mark.invalid",name:"Member",lifetime_seconds:60});
 });
 test("preserves historical SDK records", () => {
  const old={trust_mark_id:"https://mark.invalid",name:"Member",created_at:"2030-01-01T00:00:00Z"};expect(normalizeTrustMarkType(old)).toBe(old);
 });
});
