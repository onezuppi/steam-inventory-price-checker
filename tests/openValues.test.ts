// Open findings of the second review: rounding, the cancel reason, and inventory shapes.
import assert from "node:assert/strict";
import test from "node:test";
import { accountSubtitle } from "../src/lib/messages";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";
import { answering, bootWith } from "./support/intercept";

const [A, B] = IDS;
const add = (values: number[]) => Number(values.reduce((total, value) => total + value, 0).toFixed(2));

test("item rows add up to the totals even with sub-cent LIS-SKINS prices", async () => {
  const world = await createWorld();
  world.steam.inventories[A] = { "Case A": 1, "Case B": 1 };
  world.steam.inventories[B] = { "Case A": 1 };
  world.steam.lis = { "Case A": 0.014, "Case B": 0.014 };
  const app = world.boot();
  await app.scan([A, B]);
  const { stats, items } = await app.getSnapshot();

  for (const row of stats.rows.filter((entry) => entry.lis)) {
    assert.equal(add(items[row.id64].map((item) => item.lisTotal)), row.lis?.total, row.id64);
  }
  const headline = add(stats.rows.map((row) => row.lis?.total ?? 0));
  assert.equal(add(items.all.map((item) => item.lisTotal)), headline);
  assert.equal((await app.getHistory()).at(-1)?.lis?.accounts[A], 0.02);
});

test("a first scan cancelled while prices load says why the row is incomplete, also after restart", async () => {
  const world = await createWorld();
  world.steam.inventories[A] = { "Case A": 1, "Case B": 1 };
  world.steam.hold.on("market_hash_name=Case+B");
  const app = world.boot();
  const run = app.scan([A]);
  await world.steam.hold.reached();
  app.cancelScan();
  await run;

  for (const view of [app, world.boot()]) {
    const row = await rowOf(view, A);
    assert.equal(row.complete, false);
    assert.match(row.error ?? "", /cancelled before every price was loaded: 1 of 2 item types/);
    const subtitle = accountSubtitle(undefined, row, undefined);
    assert.equal(subtitle.text, "Incomplete");
    assert.match(subtitle.title ?? "", /^The scan was cancelled .* lower bound\.$/);
  }
});

// The shapes below are assumptions about Steam. They are not verified against the real service.
const asset = (assetid: string, classid: string) => ({ assetid, classid, instanceid: "0", amount: "1" });
const description = (classid: string, name: string) => ({
  classid,
  instanceid: "0",
  market_hash_name: name,
  marketable: 1,
});

for (const [label, body] of [
  ["without lists", { success: 1, total_inventory_count: 0 }],
  ["with empty lists", { success: 1, total_inventory_count: 0, assets: [], descriptions: [] }],
] as const) {
  test(`an empty inventory ${label} is a recorded zero`, async () => {
    const world = await createWorld();
    const app = bootWith(world, answering("/inventory/", () => body));
    await app.scan([A]);
    assert.deepEqual([(await rowOf(app, A)).ok, (await app.getHistory()).at(-1)?.accounts], [true, { [A]: 0 }]);
  });
}

const firstPage = {
  success: 1,
  total_inventory_count: 3,
  assets: [asset("1", "a"), asset("2", "a")],
  descriptions: [description("a", "Case A")],
  more_items: 1,
  last_assetid: "2",
};
const secondPage = {
  success: 1,
  total_inventory_count: 3,
  assets: [asset("3", "b")],
  descriptions: [description("b", "Case B")],
};

test("a two-page inventory is read from its cursor and counted completely", async () => {
  const world = await createWorld();
  const urls: string[] = [];
  const app = bootWith(
    world,
    answering("/inventory/", (url) => (urls.push(url), url.includes("start_assetid=2") ? secondPage : firstPage)),
  );
  await app.scan([A]);

  assert.equal(urls.length, 2);
  const row = await rowOf(app, A);
  assert.deepEqual([row.total_value_usd, row.assets_count, row.complete], [300, 3, true]);
});

test("a second page without assets fails the whole read instead of keeping page one", async () => {
  const world = await createWorld();
  const app = bootWith(
    world,
    answering("/inventory/", (url) => (url.includes("start_assetid") ? { success: 1 } : firstPage)),
  );
  await app.scan([A]);

  const row = await rowOf(app, A);
  assert.deepEqual([row.ok, row.scanned_at], [false, null]);
  assert.deepEqual(await app.getHistory(), []);
});
