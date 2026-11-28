// High findings 2 and 4 and medium finding 6 of the second review.
import assert from "node:assert/strict";
import { chmod, mkdir, rmdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { ProgressFrame } from "../shared/types";
import type { Backend } from "./support/backend";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const [A, B, C] = IDS;
const lastPoint = async (app: Backend) => (await app.getHistory()).at(-1);
const covered = async (app: Backend) => Object.keys((await lastPoint(app))?.accounts ?? {}).sort();

test("high 2: an account a cancel left unvalued is not carried into new points, also after restart", async () => {
  const world = await createWorld();
  world.steam.lis = { "Case A": 90, "Case B": 90, Fresh: 1, NewB: 500 };
  const app = world.boot();
  await app.scan();
  world.clock.now += 7 * HOUR;
  Object.assign(world.steam.prices, { Fresh: 1, NewB: 50 });
  world.steam.inventories[A] = { "Case A": 1, Fresh: 5 };
  world.steam.inventories[B] = { NewB: 1 };
  world.steam.hold.on("market_hash_name=Fresh");
  const run = app.scan([A, B]);
  await world.steam.hold.reached();
  app.cancelScan();
  await run;

  const row = await rowOf(app, A);
  assert.deepEqual([row.total_value_usd, row.ok], [100, true], "still shown as before");
  assert.deepEqual(await covered(app), [B, C]);
  assert.equal((await lastPoint(app))?.total, null);

  world.steam.hold.on("nothing");
  const restarted = world.boot();
  await restarted.scan([C]);
  assert.deepEqual(await covered(restarted), [B, C]);
  await restarted.scan([A]);
  assert.deepEqual(await covered(restarted), [A, B, C], "a complete observation brings it back");
});

test("high 2: a value older than 24 hours is shown but not carried into a new point", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  world.clock.now += 23 * HOUR;
  await app.scan([B]);
  assert.deepEqual(await covered(app), [A, B, C]);
  world.clock.now += 2 * HOUR;
  await app.scan([B]);
  assert.deepEqual(await covered(app), [B]);
  assert.equal((await app.getStats()).summary.totalValue, 200);
});

const priced = async () => {
  const world = await createWorld();
  const first = new Date(world.clock.now).toISOString();
  await world.boot().scan([A]);
  delete world.steam.prices["Case A"];
  return { world, first };
};

const assertApproximatePoint = async (app: Backend, first: string, points: number) => {
  const row = await rowOf(app, A);
  assert.deepEqual([row.total_value_usd, row.ok, row.complete, row.stale_since], [100, true, true, null]);
  // The date is that of the price itself, taken during the first scan.
  assert.equal(row.approx_since?.slice(0, 10), first.slice(0, 10));
  assert.equal((await app.getHistory()).length, points);
  const point = await lastPoint(app);
  assert.deepEqual([point?.accounts[A], point?.approx], [100, { [A]: row.approx_since }]);
};

test("high 4: after a confirmed 'no price' the last price is kept and recorded as approximate", async () => {
  const { world, first } = await priced();
  for (const points of [2, 3]) {
    world.clock.now += 8 * DAY;
    const app = world.boot();
    await app.scan([A]);
    await assertApproximatePoint(app, first, points);
  }
  // The remembered answer, without asking Steam again, counts the same.
  world.clock.now += HOUR;
  const app = world.boot();
  await app.scan([A]);
  await assertApproximatePoint(app, first, 4);
  assert.equal((await app.getAccountItems(A))[0].priceApproximate, true);

  world.clock.now += 8 * DAY;
  world.steam.prices["Case A"] = 120;
  await app.scan([A]);
  assert.deepEqual([(await rowOf(app, A)).approx_since, (await lastPoint(app))?.approx], [null, undefined]);
});

test("high 4: the earlier price may come from saved results when the price cache is gone", async () => {
  const { world, first } = await priced();
  await world.write("price_cache.json", "{}");
  world.clock.now += 8 * DAY;
  await world.boot().scan([A]);
  world.clock.now += HOUR;
  const app = world.boot();
  await app.scan([A]);
  await assertApproximatePoint(app, first, 3);
});

test("high 4: a failed request after a confirmed 'no price' is not a new observation", async () => {
  const { world } = await priced();
  world.clock.now += 8 * DAY;
  await world.boot().scan([A]);
  world.clock.now += 8 * DAY;
  world.steam.failingPrices = true;
  const app = world.boot();
  await app.scan([A]);

  const row = await rowOf(app, A);
  assert.deepEqual([row.total_value_usd, Boolean(row.stale_since), row.approx_since], [100, true, null]);
  assert.equal((await app.getHistory()).length, 2);
});

test("high 4: an item that never had a price stays unpriced", async () => {
  const world = await createWorld();
  delete world.steam.prices["Case A"];
  const app = world.boot();
  await app.scan([A]);
  const row = await rowOf(app, A);
  assert.deepEqual([row.total_value_usd, row.missing_prices, row.approx_since], [0, 1, null]);
});

test("medium 6: an unreadable history loses no result, and the point is added in the same session", async () => {
  const world = await createWorld();
  const history = path.join(world.dir, "scan_history.json");
  // A directory in place of the file cannot be read or written.
  await mkdir(history);
  const app = world.boot();
  const stages: ProgressFrame["stage"][] = [];
  app.onProgress((frame) => stages.push(frame.stage));
  await app.scan([A]).catch(() => {});

  assert.equal(stages.at(-1), "finished");
  assert.equal((await app.getStats()).summary.totalValue, 100);
  await assert.rejects(app.getHistory());
  assert.ok((await app.getNotices()).some((notice) => /history/i.test(notice)));
  await rmdir(history);
  assert.equal((await app.getHistory()).length, 1);
});

test("medium 6: a history write that failed is retried without a restart or another scan", async () => {
  const world = await createWorld();
  const app = world.boot();
  // The window reads the data when it opens, long before the failing write.
  await app.getStats();
  await app.scan([A]);
  const history = path.join(world.dir, "scan_history.json");
  await chmod(history, 0o444);
  world.clock.now += HOUR;
  await app.scan([A]);
  await app.getStats();
  assert.equal(JSON.parse(await world.read("scan_history.json")).length, 1);
  await chmod(history, 0o666);

  await app.getStats();
  await app.getHistory();
  assert.equal(JSON.parse(await world.read("scan_history.json")).length, 2);
});
