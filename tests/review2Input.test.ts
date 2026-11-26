// High findings 1 and 3 and medium finding 7 of the second review.
import assert from "node:assert/strict";
import test from "node:test";
import { createSteamHttp } from "../electron/steam/httpClient";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";
import { answering, bootWith } from "./support/intercept";

const HOUR = 60 * 60 * 1000;
const copy = (assetid: string) => ({ assetid, classid: "9", instanceid: "0", amount: "1" });
const descriptions = [{ classid: "9", instanceid: "0", market_hash_name: "Case A", marketable: 1 }];
const page = (ids: string[], count: number, next?: string) => ({
  success: 1,
  total_inventory_count: count,
  assets: ids.map(copy),
  descriptions,
  ...(next ? { more_items: 1, last_assetid: next } : {}),
});
const pages = (first: unknown, second: unknown) =>
  answering("/inventory/", (url) => (url.includes("start_assetid") ? second : first));

for (const count of [null, "", "0", false, undefined]) {
  test(`high 1: a count of ${JSON.stringify(count)} does not confirm an empty inventory`, async () => {
    const world = await createWorld();
    await world.boot().scan([IDS[0]]);
    const app = bootWith(world, answering("/inventory/", () => ({ success: 1, total_inventory_count: count })));
    await app.scan([IDS[0]]);

    const row = await rowOf(app, IDS[0]);
    assert.deepEqual([row.total_value_usd, row.ok], [100, false]);
    assert.equal((await app.getHistory()).length, 1);
  });
}

test("high 1: an asset repeated across pages counts once and does not make up the count", async () => {
  const world = await createWorld();
  const app = bootWith(world, pages(page(["1"], 2, "1"), page(["1"], 2)));
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.assets_count, row.complete], [100, 1, false]);
  assert.deepEqual(await app.getHistory(), []);
});

test("high 1: overlapping pages that add up to the count are a complete inventory", async () => {
  const world = await createWorld();
  const app = bootWith(world, pages(page(["1", "2"], 3, "2"), page(["2", "3"], 3)));
  await app.scan([IDS[0]]);

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.complete], [300, true]);
  assert.equal((await app.getHistory()).length, 1);
});

test("high 1: a cursor that does not move ends the read as incomplete", async () => {
  const world = await createWorld();
  let requests = 0;
  const app = bootWith(world, answering("/inventory/", () => ((requests += 1), page(["1"], 1, "1"))));
  await app.scan([IDS[0]]);

  assert.equal(requests, 2);
  assert.match((await rowOf(app, IDS[0])).error ?? "", /did not move on to the next page/);
  assert.deepEqual(await app.getHistory(), []);
});

const lisRows = (rows: unknown[]) => answering("lis-skins.com", () => rows);
const lisPoints = async (app: ReturnType<typeof bootWith>) =>
  (await app.getHistory()).flatMap((entry) => (entry.lis ? [entry.lis.accounts] : []));

for (const [label, broken] of [
  ["an unreadable price", { name: "Case A", price: "oops" }],
  ["no price", { name: "Case A" }],
  ["no name", { price: 5 }],
] as const) {
  test(`high 3: a LIS row with ${label} does not turn the item into "not listed"`, async () => {
    const world = await createWorld();
    world.steam.lis = { "Case A": 80, "Case B": 80 };
    await world.boot().scan([IDS[0]]);
    world.clock.now += HOUR;
    const app = bootWith(world, lisRows([broken, { name: "Case B", price: 80 }]));
    await app.scan([IDS[0]]);

    const row = await rowOf(app, IDS[0]);
    assert.deepEqual([row.lis?.total, row.lis_stale], [80, true]);
    assert.deepEqual(await lisPoints(app), [{ [IDS[0]]: 80 }]);
  });
}

test("high 3: a first value hit by a damaged row is a lower bound without a history point", async () => {
  const world = await createWorld();
  const app = bootWith(world, lisRows([{ name: "Case A", price: null }, { name: "Case B", price: 80 }]));
  await app.scan([IDS[0], IDS[1]]);

  assert.equal((await rowOf(app, IDS[0])).lis?.complete, false);
  // The account whose item is intact is recorded.
  assert.deepEqual(await lisPoints(app), [{ [IDS[1]]: 80 }]);
});

test("high 3: an item that is simply not in the list is still recorded as not listed", async () => {
  const world = await createWorld();
  const app = bootWith(world, lisRows([{ name: "Case B", price: 80 }, { name: "Other", price: "?" }]));
  await app.scan([IDS[0]]);

  assert.deepEqual(await lisPoints(app), [{ [IDS[0]]: 0 }]);
});

test("medium 7: two overlapping 429 answers do not hand two requests one slot", async () => {
  let now = 0;
  const timers: { at: number; wake: () => void }[] = [];
  const calls: { at: number; reply: (response: Response) => void }[] = [];
  const http = createSteamHttp({
    now: () => now,
    sleep: (ms) => new Promise<void>((wake) => timers.push({ at: now + ms, wake })),
    fetch: () => new Promise<Response>((reply) => calls.push({ at: now, reply })),
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const advanceUntil = async (done: () => boolean) => {
    for (let step = 0; step < 50 && !done(); step += 1) {
      await settle();
      timers.sort((a, b) => a.at - b.at);
      const next = done() ? undefined : timers.shift();
      if (next) {
        now = Math.max(now, next.at);
        next.wake();
      }
    }
    await settle();
  };
  const refuse = (index: number, seconds: number) =>
    calls[index].reply(new Response("null", { status: 429, headers: { "Retry-After": String(seconds) } }));

  const done = Promise.all([http.getJson("https://a"), http.getJson("https://b")]);
  await advanceUntil(() => calls.length === 2);
  refuse(0, 90);
  await settle();
  refuse(1, 60);
  await advanceUntil(() => calls.length === 3);
  calls[2].reply(new Response("{}"));
  await advanceUntil(() => calls.length === 4);
  calls[3].reply(new Response("{}"));
  await done;
  assert.ok(calls[3].at - calls[2].at >= 4200, `sent at ${calls.map((call) => call.at).join(", ")}`);
});
