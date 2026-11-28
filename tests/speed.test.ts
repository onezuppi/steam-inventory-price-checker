import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";

const HOUR = 60 * 60 * 1000;

test("A: LIS-SKINS values are shown while Steam prices are still loading", async () => {
  const world = await createWorld();
  world.steam.lis = { "Case A": 80 };
  world.steam.hold.on("priceoverview");
  const app = world.boot();
  const scan = app.scan([IDS[0]]);
  await world.steam.hold.reached();

  const row = await rowOf(app, IDS[0]);
  assert.equal(row.lis?.total, 80);
  assert.equal(row.lis?.complete, true);
  assert.deepEqual([row.pending_types, row.complete, row.error], [1, false, null]);
  assert.equal((await app.getAccountItems(IDS[0]))[0].lisPrice, 80);
  // Nothing provisional reaches the disk.
  assert.equal((await world.files()).includes("last_scan.json"), false);

  world.steam.hold.release();
  await scan;
  assert.deepEqual([(await rowOf(app, IDS[0])).total_value_usd, (await rowOf(app, IDS[0])).pending_types], [100, 0]);
});

test("A: the revision in progress frames grows as results improve", async () => {
  const world = await createWorld();
  const app = world.boot();
  const revisions: number[] = [];
  app.onProgress((frame) => revisions.push(frame.revision));
  await app.scan();

  assert.ok(new Set(revisions).size >= 4, `revisions: ${revisions}`);
});

test("A: Steam is asked for unknown prices by expected value, before refreshing known ones", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { Old: 1 };
  world.steam.prices = { Old: 500, Cheap: 1, Dear: 90, Unlisted: 3, Medal: 0 };
  const app = world.boot();
  await app.scan([IDS[0]]);

  world.clock.now += 7 * HOUR;
  world.steam.requests.length = 0;
  world.steam.inventories[IDS[0]] = { Old: 1, Medal: 1, Cheap: 1, Unlisted: 1, Dear: 2 };
  world.steam.unmarketable.add("Medal");
  world.steam.lis = { Cheap: 1, Dear: 80, Old: 400 };
  await app.scan([IDS[0]]);

  assert.deepEqual(world.steam.pricedNames(), ["Dear", "Cheap", "Unlisted", "Old", "Medal"]);
});

test("A: profile pages are requested only after prices", async () => {
  const world = await createWorld();
  await world.boot().scan();
  const kinds = world.steam.steamRequests().map((url) => new URL(url).pathname.split("/")[1]);

  assert.ok(kinds.lastIndexOf("market") < kinds.indexOf("profiles"), kinds.join());
});

test("A: a confirmed missing price of an unmarketable item is trusted for a week", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { "Case A": 1, Medal: 1 };
  world.steam.unmarketable.add("Medal");
  const medalRequests = () => world.steam.pricedNames().filter((name) => name === "Medal").length;

  await world.boot().scan([IDS[0]]);
  world.clock.now += 6 * 24 * HOUR;
  await world.boot().scan([IDS[0]]);
  assert.equal(medalRequests(), 1);

  world.clock.now += 2 * 24 * HOUR;
  await world.boot().scan([IDS[0]]);
  assert.equal(medalRequests(), 2);
});
