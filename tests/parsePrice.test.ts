import assert from "node:assert/strict";
import test from "node:test";
import { createSteamHttp } from "../electron/steam/httpClient";
import { fetchMarketPrice } from "../electron/steam/marketPrice";
import { parsePrice } from "../electron/steam/parsePrice";

test("parses Steam price labels in both separator styles", () => {
  const cases: [string, number][] = [
    ["$0.03", 0.03],
    ["$1,234.56", 1234.56],
    ["1.234,56€", 1234.56],
    ["1 234,56 zł", 1234.56],
    ["$12", 12],
    ["$1,234", 1234],
    ["$1,234,567", 1234567],
    ["1.234 €", 1234],
    ["12,50 pуб.", 12.5],
    ["1 234 pуб.", 1234],
    ["Rs. 1,50", 1.5],
    ["12,--€", 12],
    ["0,500", 0.5],
    ["CHF 1.5", 1.5],
  ];
  for (const [label, expected] of cases) {
    assert.equal(parsePrice(label), expected, label);
  }
});

test("returns 0 when there is no price", () => {
  for (const value of ["", "free", undefined, null, 5]) {
    assert.equal(parsePrice(value), 0);
  }
});

const respondingWith = (body: string, status = 200) =>
  createSteamHttp({ fetch: async () => new Response(body, { status }), sleep: async () => {}, now: () => 0 });

test("prefers the median price and falls back to the lowest", async () => {
  const both = respondingWith('{"success":true,"median_price":"$2.00","lowest_price":"$1.00"}');
  assert.equal((await fetchMarketPrice(both, "x")).price, 2);
  const lowest = respondingWith('{"success":true,"lowest_price":"$1.00"}');
  assert.equal((await fetchMarketPrice(lowest, "x")).price, 1);
});

test("only for an unsellable item does HTTP 500 with success:false mean Steam has no price", async () => {
  const noListing = respondingWith('{"success":false}', 500);
  assert.equal((await fetchMarketPrice(noListing, "x", { unsellable: true })).price, 0);
  await assert.rejects(fetchMarketPrice(noListing, "x"), /HTTP 500/);
});

test("blocked or broken responses are errors, never a missing price", async () => {
  await assert.rejects(fetchMarketPrice(respondingWith('{"success":false}', 403), "x"), /HTTP 403/);
  await assert.rejects(fetchMarketPrice(respondingWith("null"), "x"), /did not answer the price request/);
  await assert.rejects(fetchMarketPrice(respondingWith("<!DOCTYPE html>"), "x"), /unreadable response/);
  await assert.rejects(fetchMarketPrice(respondingWith("busy", 503), "x"), /HTTP 503/);
  await assert.rejects(fetchMarketPrice(respondingWith("", 429), "x"), /rate limiting/);
});
