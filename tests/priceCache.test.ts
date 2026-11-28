import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { createNotices } from "../electron/storage/notices";
import { createPriceCache } from "../electron/storage/priceCache";
import {
  MISSING_PRICE_TTL_SECONDS,
  PRICE_TTL_SECONDS,
  PriceRecord,
  priceStatus,
} from "../electron/storage/priceCacheRules";
import { createTempDir } from "./support/tempDir";

const record = (patch: Partial<PriceRecord>): PriceRecord => ({
  price: 1,
  source: "median_price",
  rawLowest: "",
  rawMedian: "",
  updatedAt: 1000,
  ...patch,
});

test("a price is fresh up to its TTL and refetched after it", () => {
  assert.deepEqual(priceStatus(record({}), 1000 + PRICE_TTL_SECONDS), { fresh: true, needsFetch: false });
  assert.deepEqual(priceStatus(record({}), 1001 + PRICE_TTL_SECONDS), { fresh: false, needsFetch: true });
  assert.deepEqual(priceStatus(undefined, 0), { fresh: false, needsFetch: true });
});

test("a missing price is not refetched until its own TTL passes", () => {
  const missing = record({ price: 0, missingAt: 1000 });
  assert.equal(priceStatus(missing, 1000 + MISSING_PRICE_TTL_SECONDS).needsFetch, false);
  assert.equal(priceStatus(missing, 1001 + MISSING_PRICE_TTL_SECONDS).needsFetch, true);
});

test("an expired price survives a later 'no price' answer as a fallback", async () => {
  const clock = { now: 0 };
  const dir = await createTempDir();
  const cache = createPriceCache(dir, createNotices(), () => clock.now);
  await cache.savePrice("A", { price: 3, source: "median_price", rawLowest: "", rawMedian: "$3.00" });
  clock.now = (PRICE_TTL_SECONDS + 10) * 1000;
  await cache.saveMissing("A");

  assert.deepEqual(await cache.lookup(["A"]), { fresh: {}, expired: { A: { price: 3, updatedAt: 0 } }, toFetch: [] });
});

test("item names that clash with object internals are treated as unknown", async () => {
  const dir = await createTempDir();
  const cache = createPriceCache(dir, createNotices(), () => 0);

  assert.deepEqual((await cache.lookup(["constructor"])).toFetch, ["constructor"]);
});

test("a cache written by the previous version still loads", async () => {
  const dir = await createTempDir();
  const old = { A: { price: 2, source: "median_price", rawLowest: "", rawMedian: "$2.00", updatedAt: 100 } };
  await writeFile(path.join(dir, "price_cache.json"), JSON.stringify(old, null, 2));
  const notices = createNotices();

  const lookup = await createPriceCache(dir, notices, () => 100_000).lookup(["A"]);

  assert.deepEqual(lookup.fresh, { A: { price: 2, updatedAt: 100 } });
  assert.deepEqual(notices.list(), []);
});
