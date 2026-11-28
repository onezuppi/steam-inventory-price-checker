import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf, World } from "./support/harness";

const lastStage = (world: ReturnType<World["boot"]>) => {
  const seen = { stage: "" };
  world.onProgress((frame) => (seen.stage = frame.stage));
  return seen;
};

test("B: cancel during an in-flight request keeps finished accounts and leaves the rest alone", async () => {
  const world = await createWorld();
  world.steam.lis = { "Case A": 80, "Case B": 70 };
  const app = world.boot();
  await app.scan();
  const before = await rowOf(app, IDS[1]);

  world.clock.now += 7 * 60 * 60 * 1000;
  world.steam.prices = { "Case A": 110, "Case B": 130 };
  world.steam.hold.on("market_hash_name=Case+B");
  const progress = lastStage(app);
  const scan = app.scan([IDS[0], IDS[1]]);
  await world.steam.hold.reached();
  app.cancelScan();
  await scan;

  assert.equal(progress.stage, "cancelled");
  assert.equal(app.isScanning(), false);
  assert.equal((await rowOf(app, IDS[0])).total_value_usd, 110);
  const untouched = await rowOf(app, IDS[1]);
  assert.deepEqual([untouched.total_value_usd, untouched.error, untouched.ok], [100, null, true]);
  assert.equal(untouched.scanned_at, before.scanned_at);
  const point = (await app.getHistory()).at(-1);
  // The interrupted account keeps its value on screen, but its newer inventory was not priced.
  assert.deepEqual([point?.total, point?.accounts], [null, { [IDS[0]]: 110, [IDS[2]]: 0 }]);
  assert.equal((await rowOf(world.boot(), IDS[0])).total_value_usd, 110);
});

test("B: cancel with nothing finished changes nothing", async () => {
  const world = await createWorld();
  world.steam.hold.on("/inventory/");
  const app = world.boot();
  const scan = app.scan();
  await world.steam.hold.reached();
  app.cancelScan();
  await scan;

  assert.deepEqual(await app.getHistory(), []);
  assert.deepEqual((await app.getStats()).rows.map((row) => [row.scanned_at, row.error]), [
    [null, null],
    [null, null],
    [null, null],
  ]);
});

test("B: a first scan cancelled mid-pricing is stored as incomplete, with no Steam history", async () => {
  const world = await createWorld();
  world.steam.hold.on("priceoverview");
  const app = world.boot();
  const scan = app.scan([IDS[0]]);
  await world.steam.hold.reached();
  app.cancelScan();
  await scan;

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.complete, row.ok, row.pending_types], [false, false, 0]);
  assert.match(row.error ?? "", /cancelled before every price was loaded/);
  assert.deepEqual(await app.getHistory(), []);
});

test("B: cancel interrupts a delay between requests, and no more requests follow", async () => {
  const world = await createWorld();
  world.freezeSleeps.from = 1;
  const app = world.boot();
  const scan = app.scan();
  await new Promise((resolve) => setTimeout(resolve, 50));
  const sent = world.steam.requests.length;
  app.cancelScan();
  await scan;

  assert.equal(world.steam.requests.length, sent);
  assert.equal(app.isScanning(), false);
});

test("B: cancelling when nothing runs is harmless, and a new scan works afterwards", async () => {
  const world = await createWorld();
  const app = world.boot();
  app.cancelScan();
  await app.scan([IDS[0]]);
  assert.equal((await rowOf(app, IDS[0])).total_value_usd, 100);
});
