import assert from "node:assert/strict";
import test from "node:test";
import { createLisSkins, parsePriceList } from "../electron/pricing/lisSkins";

test("parses the public LIS-SKINS price list", () => {
  const prices = parsePriceList([
    {
      name: "AK-47 | Redline (Field-Tested)",
      price: 42.5,
      unlocked_price: 42.5,
      url: "https://app.lis-skins.com/market/csgo/ak-47-redline-field-tested/",
      count: 17,
    },
    { name: "broken", price: 0 },
  ]);

  assert.deepEqual(prices.get("AK-47 | Redline (Field-Tested)"), {
    price: 42.5,
    unlockedPrice: 42.5,
    url: "https://app.lis-skins.com/market/csgo/ak-47-redline-field-tested/",
    count: 17,
  });
  assert.equal(prices.has("broken"), false);
});

test("supports the documented object response shape", () => {
  const prices = parsePriceList({ items: [{ name: "Sticker | Example", price: "1.25" }] });
  assert.equal(prices.get("Sticker | Example")?.price, 1.25);
});

test("serves the previous list as stale when a refresh fails", async () => {
  const clock = { now: 0 };
  let status = 200;
  const lisSkins = createLisSkins({
    fetch: async () => new Response('[{"name":"A","price":1}]', { status }),
    now: () => clock.now,
  });
  assert.equal((await lisSkins.getPrices()).stale, false);

  status = 503;
  clock.now = 6 * 60 * 1000;
  const list = await lisSkins.getPrices();
  assert.deepEqual([list.stale, list.fetchedAt, list.prices.size], [true, 0, 1]);
});
