import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";

test("F: one failed price keeps the last complete value and records no understated point", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  world.steam.inventories[IDS[0]] = { "Case A": 1, New: 1 };
  world.steam.failingPriceNames.add("New");
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.complete, row.ok], [100, true, false]);
  assert.match(row.error ?? "", /prices are incomplete: 1 of 2/);
  assert.equal((await app.getHistory()).length, 1);
});

test("F: a first scan with a failed price is shown as incomplete and stays out of history", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { "Case A": 1, New: 1 };
  world.steam.failingPriceNames.add("New");
  const app = world.boot();
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.complete, row.ok], [100, false, false]);
  assert.deepEqual(await app.getHistory(), []);

  // A later complete account is recorded, but there is no honest "all accounts" total yet.
  await app.scan([IDS[1]]);
  const point = (await app.getHistory()).at(-1);
  assert.deepEqual([point?.total, point?.accounts], [null, { [IDS[1]]: 100 }]);
});

test("F: an expired price used because the refresh failed counts in the value but not in history", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  world.clock.now += 7 * 60 * 60 * 1000;
  world.steam.failingPrices = true;
  await app.scan([IDS[0]]);

  assert.deepEqual([(await rowOf(app, IDS[0])).complete, (await app.getHistory()).length], [true, 1]);
});

test("E: LIS-SKINS values are recorded separately, with unlisted types counted", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { "Case A": 2, "Case B": 1 };
  world.steam.lis = { "Case A": 80 };
  const app = world.boot();
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.lis?.total, row.lis?.unlisted_types, row.total_value_usd], [160, 1, 300]);
  // The other accounts are not covered yet.
  assert.deepEqual((await app.getHistory())[0].lis, { total: null, accounts: { [IDS[0]]: 160 } });
});

test("E: without LIS-SKINS no LIS value or LIS history is invented", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);

  assert.equal((await rowOf(app, IDS[0])).lis, null);
  assert.equal((await app.getHistory())[0].lis, undefined);
});

test("I: a truncated inventory is reported and never counted as complete", async () => {
  const world = await createWorld();
  world.steam.endlessInventories.add(IDS[0]);
  world.steam.lis = { "Case A": 80 };
  const app = world.boot();
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.complete, row.ok, row.lis?.complete], [false, false, false]);
  assert.match(row.error ?? "", /inventory was cut off after 50 pages/);
  assert.deepEqual(await app.getHistory(), []);
});
