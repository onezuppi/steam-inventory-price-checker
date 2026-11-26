import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { createWorld } from "./support/harness";

test("bug 3: a failed rescan keeps the last value and marks the row, also after restart", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  world.steam.failingInventories.add(IDS[0]);
  await app.scan([IDS[0]]);

  for (const backend of [app, world.boot()]) {
    const { rows, summary } = await backend.getStats();
    const row = rows.find((entry) => entry.id64 === IDS[0]);
    assert.equal(row?.ok, false);
    assert.match(row?.error ?? "", /403/);
    assert.equal(row?.total_value_usd, 100);
    assert.equal(summary.totalValue, 200);
    assert.equal(summary.errorAccounts, 1);
  }

  world.steam.failingInventories.clear();
  await app.scan([IDS[0]]);
  const healed = (await app.getStats()).rows.find((entry) => entry.id64 === IDS[0]);
  assert.equal(healed?.ok, true);
  assert.equal(healed?.error, null);
});

test("bug 5: a failed first scan records no history point", async () => {
  const world = await createWorld();
  world.steam.failingInventories.add(IDS[0]);
  const app = world.boot();
  await app.scan([IDS[0]]);

  assert.deepEqual(await app.getHistory(), []);
  assert.equal((await app.getStats()).summary.lastUpdated, "");
});

test("bug 5: a scan in which no price could be loaded is not real data", async () => {
  const world = await createWorld();
  world.steam.failingPrices = true;
  const app = world.boot();
  await app.scan([IDS[0]]);

  assert.deepEqual(await app.getHistory(), []);
  assert.equal((await app.getStats()).rows[0].ok, false);
});

test("bug 5: a really empty inventory is real data", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[2]]);

  assert.equal((await app.getHistory()).length, 1);
});

test("bug 8: an item without a Steam price is not requested again within the TTL", async () => {
  const world = await createWorld();
  world.steam.inventories[IDS[0]] = { "Case A": 1, Medal: 1 };
  const requests = () => world.steam.requests.filter((url) => url.includes("market_hash_name=Medal")).length;

  await world.boot().scan([IDS[0]]);
  assert.equal(requests(), 1);
  await world.boot().scan([IDS[0]]);
  assert.equal(requests(), 1);

  world.clock.now += 7 * 60 * 60 * 1000;
  await world.boot().scan([IDS[0]]);
  assert.equal(requests(), 2);
});
