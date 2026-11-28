import assert from "node:assert/strict";
import test from "node:test";
import type { ProgressFrame } from "../shared/types";
import { parseRetryAfter } from "../electron/steam/rateLimit";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";

test("C: Retry-After is read as seconds or as a date", () => {
  assert.equal(parseRetryAfter("90", 0), 90_000);
  assert.equal(parseRetryAfter("Thu, 01 Jan 1970 00:01:00 GMT", 10_000), 50_000);
  assert.equal(parseRetryAfter("soon", 0), null);
  assert.equal(parseRetryAfter(null, 0), null);
});

test("C: Retry-After is respected and the wait is announced", async () => {
  const world = await createWorld();
  world.steam.rateLimit = { retryAfter: "90", remaining: 1 };
  const app = world.boot();
  const messages: string[] = [];
  app.onProgress((frame) => messages.push(frame.message));
  await app.scan([IDS[0]]);

  assert.ok(world.sleeps.includes(90_000), world.sleeps.join());
  assert.ok(messages.some((message) => /rate limit.*90 s/i.test(message)), messages.join("|"));
  assert.equal((await rowOf(app, IDS[0])).total_value_usd, 100);
});

test("C: without Retry-After the waits grow, then all Steam requests stop", async () => {
  const world = await createWorld();
  world.steam.rateLimit = { remaining: 1000 };
  const app = world.boot();
  let frame: ProgressFrame | undefined;
  app.onProgress((next) => (frame = next));
  await app.scan();

  assert.deepEqual(world.sleeps.filter((ms) => ms >= 30_000), [30_000, 60_000, 120_000]);
  assert.equal(world.steam.steamRequests().length, 4);
  assert.match((await rowOf(app, IDS[1])).error ?? "", /Steam is rate limiting requests.*after \d\d:\d\d/);
  assert.ok(frame?.errors.every((message) => !message.includes("429")));

  await app.scan();
  assert.equal(world.steam.steamRequests().length, 4, "no requests during the cooldown");

  world.steam.rateLimit = null;
  world.clock.now += 6 * 60 * 1000;
  await app.scan([IDS[0]]);
  assert.equal((await rowOf(app, IDS[0])).error, null);
});

test("C: a long Retry-After is not waited out, it blocks further requests", async () => {
  const world = await createWorld();
  world.steam.rateLimit = { retryAfter: "3600", remaining: 1000 };
  await world.boot().scan();

  assert.equal(world.steam.steamRequests().length, 1);
  assert.equal(world.sleeps.some((ms) => ms > 120_000), false);
});

test("C: blocked in the middle of pricing stops the remaining price requests", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { "Case A": 1, "Case B": 1, "Case C": 1 };
  world.steam.hold.on("priceoverview");
  const app = world.boot();
  let errors: string[] = [];
  app.onProgress((frame) => (errors = frame.errors));
  const scan = app.scan([IDS[0]]);
  await world.steam.hold.reached();
  world.steam.rateLimit = { retryAfter: "3600", remaining: 1000 };
  world.steam.hold.release();
  await scan;

  assert.equal(world.steam.pricedNames().length, 1);
  assert.equal(errors.filter((message) => message.includes("rate limiting")).length, 1);
  assert.equal((await rowOf(app, IDS[0])).complete, false);
});

test("C: a private inventory gets a readable message and is not retried", async () => {
  const world = await createWorld();
  world.steam.failingInventories.add(IDS[0]);
  const app = world.boot();
  await app.scan([IDS[0]]);

  assert.match((await rowOf(app, IDS[0])).error ?? "", /inventory is private.*HTTP 403/i);
  assert.equal(world.steam.requests.filter((url) => url.includes("/inventory/")).length, 1);
});
