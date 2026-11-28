import assert from "node:assert/strict";
import test from "node:test";
import { createExternalFetch } from "../electron/externalFetch";

test("outside requests carry no cookies, skip the HTTP cache and keep what the caller set", async () => {
  const seen: [string, RequestInit | undefined][] = [];
  const fetch = createExternalFetch(async (url, init) => {
    seen.push([url, init]);
    return new Response("ok");
  });
  const { signal } = new AbortController();
  await fetch("https://steamcommunity.com/x", { headers: { Accept: "a" }, signal });
  await fetch(new URL("https://lis-skins.com/y"));

  assert.deepEqual(seen, [
    ["https://steamcommunity.com/x", { headers: { Accept: "a" }, signal, credentials: "omit", cache: "no-store" }],
    ["https://lis-skins.com/y", { credentials: "omit", cache: "no-store" }],
  ]);
});
