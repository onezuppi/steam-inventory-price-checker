import assert from "node:assert/strict";
import test from "node:test";
import { buildItemRows } from "../electron/domain/items";
import { emptyResults, ScanResults } from "../electron/domain/results";
import { summarizeInventory } from "../electron/steam/inventory";
import { IDS } from "./support/fakeSteam";
import { ACCOUNTS } from "./support/harness";

const line = (amount: number, price: number, pricedAt: string, stale = false) => ({ amount, price, pricedAt, stale });
const lisLine = (amount: number) => ({ ...line(amount, 1.2, "lis-time"), url: "u", count: 4 });

const results: ScanResults = {
  ...emptyResults(),
  valuations: {
    [IDS[0]]: { steam: { A: line(2, 1.5, "t1"), B: line(1, 20, "t1", true) }, lis: { A: lisLine(2) } },
    [IDS[1]]: { steam: { A: line(3, 1.5, "t2") }, lis: { A: lisLine(3) } },
    "removed-account": { steam: { A: line(100, 9, "t3") }, lis: {} },
  },
};

test("aggregates listed accounts only and sorts by Steam total", () => {
  const rows = buildItemRows("all", ACCOUNTS, results);
  assert.deepEqual(rows.map((row) => [row.name, row.steamAmount, row.total, row.lisTotal, row.accounts.length]), [
    ["B", 1, 20, 0, 1],
    ["A", 5, 7.5, 6, 2],
  ]);
  assert.deepEqual(rows[1].accounts.map((entry) => [entry.nickname, entry.steamAmount, entry.lisAmount]), [
    ["acc1", 2, 2],
    ["acc2", 3, 3],
  ]);
});

test("reports the LIS-SKINS comparison and which prices are earlier ones", () => {
  const [b, a] = buildItemRows("all", ACCOUNTS, results);
  assert.deepEqual(
    [a.pricePercentOfSteam, a.priceVaries, a.priceUpdatedAt, a.marketCount],
    [80, false, "lis-time", 4],
  );
  assert.deepEqual([b.pricePercentOfSteam, b.priceStale, b.lisStale, b.marketCount], [null, true, false, null]);
});

test("a single account scope, and unknown accounts", () => {
  assert.deepEqual(buildItemRows(IDS[1], ACCOUNTS, results).map((row) => row.steamAmount), [3]);
  assert.deepEqual(buildItemRows("removed-account", ACCOUNTS, results), []);
});

test("inventory assets are counted by market name", () => {
  const assets = [
    { classid: "1", instanceid: "0", amount: "2" },
    { classid: "1", instanceid: "0" },
    { classid: "9", instanceid: "0" },
  ];
  const descriptions = [{ classid: "1", instanceid: "0", market_hash_name: "A" }];
  assert.deepEqual(summarizeInventory(assets, descriptions), {
    assets_count: 3,
    item_types: 1,
    name_counts: { A: 3 },
    unmarketable: [],
  });
});
