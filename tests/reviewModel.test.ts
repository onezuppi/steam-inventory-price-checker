// Findings 1, 4, 5 and 6 of the external review: one saved valuation per account.
import assert from "node:assert/strict";
import { chmod } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { ProgressFrame } from "../shared/types";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf, World } from "./support/harness";
import type { Backend } from "./support/backend";

const HOURS_7 = 7 * 60 * 60 * 1000;
const itemSum = async (app: Backend, scope = "all") =>
  (await app.getAccountItems(scope)).reduce((sum, item) => sum + item.total, 0);
/** The copies made of `file` before it was first rewritten. */
const upgradeCopies = async (world: World, file: string) => {
  const names = (await world.files()).filter((name) => name.startsWith(`${file}.before-upgrade-`));
  return Promise.all(names.map((name) => world.read(name)));
};
const totals = async (app: Backend) => (await app.getHistory()).map((entry) => entry.total);

test("1: after a partial scan the item list still adds up to the headline, also after restart", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[1]] = { "Case A": 1 };
  const app = world.boot();
  await app.scan();
  world.clock.now += HOURS_7;
  world.steam.prices["Case A"] = 150;
  await app.scan([IDS[1]]);

  for (const view of [app, world.boot()]) {
    assert.equal((await view.getStats()).summary.totalValue, 250);
    assert.equal(await itemSum(view), 250);
    assert.equal(await itemSum(view, IDS[0]), 100);
    const [item] = await view.getAccountItems("all");
    assert.deepEqual([item.steamAmount, item.priceVaries], [2, true]);
  }
});

test("1: a kept Steam value keeps its own item list even when the inventory changed", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  world.steam.inventories[IDS[0]] = { New: 3 };
  world.steam.failingPriceNames.add("New");
  world.steam.lis = { New: 5 };
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.equal(await itemSum(world.boot()), row.total_value_usd);
  const items = await app.getAccountItems(IDS[0]);
  assert.equal(items.reduce((sum, item) => sum + item.lisTotal, 0), row.lis?.total);
});

test("4: a fallback Steam price is shown with its date and is not a new observation", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  const firstScan = new Date(world.clock.now).toISOString().slice(0, 10);
  world.clock.now += HOURS_7;
  world.steam.failingPrices = true;
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.complete], [100, true]);
  assert.equal(row.stale_since?.slice(0, 10), firstScan);
  assert.equal((await app.getHistory()).length, 1);
});

test("4: a fallback LIS-SKINS list is marked with its date and records no LIS point", async () => {
  const world = await createWorld();
  world.steam.lis = { "Case A": 80 };
  const app = world.boot();
  await app.scan([IDS[0]]);
  world.clock.now += HOURS_7;
  world.steam.lis = null;
  world.steam.inventories[IDS[0]] = { "Case A": 1, New: 1 };
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.ok(row.lis?.stale_since);
  const lisPoints = (await app.getHistory()).filter((entry) => entry.lis);
  assert.equal(lisPoints.length, 1);
});

test("5: results that cannot be written leave no history point and no new total on screen", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  const stages: ProgressFrame["stage"][] = [];
  app.onProgress((frame) => stages.push(frame.stage));
  const results = path.join(world.dir, "last_scan.json");
  await chmod(results, 0o444);
  world.clock.now += HOURS_7;
  world.steam.prices["Case A"] = 150;
  await app.scan([IDS[0]]).catch(() => {});
  await chmod(results, 0o666);

  assert.equal(stages.at(-1), "unsaved");
  assert.equal((await app.getStats()).summary.totalValue, 100);
  assert.deepEqual(await totals(app), [null]);
  assert.equal((await world.boot().getStats()).summary.totalValue, 100);
});

test("5: a point whose history write failed is added once after restart", async () => {
  const world = await createWorld([{ nickname: "a", id64: IDS[0] }]);
  const app = world.boot();
  await app.scan();
  const history = path.join(world.dir, "scan_history.json");
  await chmod(history, 0o444);
  world.clock.now += HOURS_7;
  world.steam.prices["Case A"] = 150;
  await app.scan();
  await chmod(history, 0o666);
  assert.equal(JSON.parse(await world.read("scan_history.json")).length, 1);

  assert.deepEqual(await totals(world.boot()), [100, 150]);
  assert.deepEqual(await totals(world.boot()), [100, 150]);
});

const LEGACY = JSON.stringify([
  { ts: "2025-12-01T00:00:00.000Z", total: 0, items: 5, accounts: { [IDS[0]]: 0 } },
]);

test("6: legacy values are marked unknown, backed up, and never carried into new points", async () => {
  const world = await createWorld();
  await world.write("scan_history.json", LEGACY);
  const app = world.boot();
  const legacy = await rowOf(app, IDS[0]);
  assert.deepEqual([legacy.total_value_usd, legacy.legacy], [0, true]);
  assert.deepEqual(await upgradeCopies(world, "scan_history.json"), [LEGACY]);
  assert.ok((await app.getNotices()).some((notice) => notice.includes("earlier version")));

  await app.scan([IDS[1]]);
  const [old, added] = await app.getHistory();
  assert.deepEqual(old, JSON.parse(LEGACY)[0]);
  // New points are still recorded; the unknown account is simply not covered.
  assert.deepEqual([added.v, added.total, added.accounts], [2, null, { [IDS[1]]: 100 }]);
  assert.deepEqual(await upgradeCopies(world, "scan_history.json"), [LEGACY]);
});

test("6: results saved without priced lines load as legacy, with a backup", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  const saved = JSON.parse(await world.read("last_scan.json"));
  const { valuations, unrecorded, ...older } = saved;
  const row = older.rows[IDS[0]];
  delete row.legacy;
  delete row.stale_since;
  older.inventories = { [IDS[0]]: { assets_count: 1, item_types: 1, name_counts: { "Case A": 1 } } };
  const original = JSON.stringify(older);
  await world.write("last_scan.json", original);

  const upgraded = world.boot();
  assert.equal((await rowOf(upgraded, IDS[0])).legacy, true);
  assert.equal(await itemSum(upgraded), 100);
  assert.deepEqual(await upgradeCopies(world, "last_scan.json"), [original]);
});
