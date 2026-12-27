import { it, expect, jest } from "@jest/globals";
import { ClavexClient } from "../index.js";
it("validates the explicit end of the page sequence", async () => {
  const fetch = jest.fn<typeof globalThis.fetch>();
  const client = new ClavexClient("https://lab.invalid", { token:"synthetic", fetch });
  for (const items of [[],[{id:"u"}]]) {
    const page = {items,has_more:false};
    fetch.mockResolvedValueOnce(Response.json(page));
    await expect(client.users.listPage("o")).resolves.toEqual(page);
  }
  for (const body of [{items:[]},{items:[null],has_more:false},{items:[],has_more:true,next_cursor:"same"}]) {
    fetch.mockResolvedValueOnce(Response.json(body));
    await expect(client.groups.listPage("o",{cursor:"same"})).rejects.toThrow();
  }
  expect(fetch).toHaveBeenCalledTimes(5);
});
