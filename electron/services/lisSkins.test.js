const test = require("node:test");
const assert = require("node:assert/strict");
const { parsePriceList } = require("./lisSkins");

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
  assert.equal(prices.get("Sticker | Example").price, 1.25);
});
