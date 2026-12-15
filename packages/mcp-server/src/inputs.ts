import { z } from "zod";

// The SDK exports the Zod input schema. Keep the existing closed JSON
// object contract while continuing to strip unknown properties at runtime.
export function toolInput<T extends z.ZodRawShape>(shape: T) {
  return z.object(shape).meta({ additionalProperties: false });
}

// Existing IDs use the UUID wire shape without a version/variant restriction.
export const identifier = z.guid().meta({ format: "uuid" });

// Zod 4 URL parsing trims input. Validate with the same URL parser without
// changing the registered value forwarded to IAM.
export const uri = z.string().refine(value => {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}, "Invalid URL").meta({ format: "uri" });
