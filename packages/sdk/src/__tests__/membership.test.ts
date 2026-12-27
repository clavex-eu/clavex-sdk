import { it, expect, jest } from "@jest/globals";
import { ClavexClient } from "../index.js";

it.each([204,409])("submits a single membership request (%d)", async status => {
  const fetch = jest.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, {status}));
  const client = new ClavexClient("https://lab.invalid", { token:"synthetic", fetch });
  const result = client.groups.addMember("o","g","u");
  if (status === 204) await result;
  else await expect(result).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, options] = fetch.mock.calls[0]!;
  expect(String(url)).toBe("https://lab.invalid/api/v1/organizations/o/groups/g/members");
  expect(options?.method).toBe("POST");
  expect(JSON.parse(String(options?.body))).toEqual({user_id:"u"});
});
