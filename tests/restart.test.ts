import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { createWorld } from "./support/harness";

test("bug 1: after restart, a partial scan keeps the other accounts in the total", async () => {
  const world = await createWorld();
  await world.boot().scan();

  const restarted = world.boot();
  await restarted.scan([IDS[0]]);
  const { summary, rows } = await restarted.getStats();
  const history = await restarted.getHistory();

  assert.equal(summary.totalValue, 200);
  assert.equal(history.at(-1)?.total, 200);
  assert.equal(summary.errorAccounts, 0);
  assert.equal(rows.find((row) => row.id64 === IDS[1])?.total_value_usd, 100);
});

test("bug 1: accounts that were never scanned are not errors", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([IDS[0]]);
  const { summary, rows } = await app.getStats();

  assert.equal(summary.errorAccounts, 0);
  assert.equal(rows.find((row) => row.id64 === IDS[1])?.error ?? null, null);
});

test("bug 1: data from an older version (history only) still counts after a partial scan", async () => {
  const world = await createWorld();
  const accounts = { [IDS[0]]: 100, [IDS[1]]: 100 };
  await world.write(
    "scan_history.json",
    JSON.stringify([{ ts: "2025-12-01T00:00:00.000Z", total: 200, items: 2, accounts }]),
  );
  const app = world.boot();
  assert.equal((await app.getStats()).summary.totalValue, 200);
  assert.equal((await app.getStats()).summary.totalItems, 2);

  await app.scan([IDS[0]]);
  const { summary } = await app.getStats();
  assert.equal(summary.totalValue, 200);
  assert.equal(summary.totalItems, 2);
});

test("bug 2: items, prices, rows and summary are restored after restart", async () => {
  const world = await createWorld();
  const first = world.boot();
  await first.scan();
  const stats = await first.getStats();
  const items = await first.getAccountItems("all");
  assert.equal(items.length, 2);

  const restarted = world.boot();
  assert.deepEqual(await restarted.getStats(), stats);
  assert.deepEqual(await restarted.getAccountItems("all"), items);
  assert.equal((await restarted.getAccountItems(IDS[0]))[0].total, 100);
});
