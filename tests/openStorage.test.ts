// Open findings of the second review: one snapshot, account changes, backups and history point ids.
import assert from "node:assert/strict";
import { chmod, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { Backend } from "./support/backend";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf, World } from "./support/harness";

const HOUR = 60 * 60 * 1000;
const [A, B] = IDS;
const readOnly = (world: World, file: string, on: boolean) => chmod(path.join(world.dir, file), on ? 0o444 : 0o666);
const itemNames = async (app: Backend, scope: string) =>
  ((await app.getSnapshot()).items[scope] ?? []).map((item) => item.name);

test("headline and item tables of every scope come from one snapshot", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  const { stats, items, accounts } = await app.getSnapshot();

  assert.deepEqual(Object.keys(items).sort(), ["all", ...accounts.map((account) => account.id64)].sort());
  for (const row of stats.rows) {
    const sum = items[row.id64].reduce((total, item) => total + item.total, 0);
    assert.equal(sum, row.total_value_usd);
  }
  assert.equal(items.all.reduce((total, item) => total + item.total, 0), stats.summary.totalValue);
});

test("a value known only from old history is reported as having no item breakdown", async () => {
  const world = await createWorld();
  const old = { ts: "2025-12-01T00:00:00.000Z", total: 7, items: 2, accounts: { [A]: 7 } };
  await world.write("scan_history.json", JSON.stringify([old]));
  const app = world.boot();
  assert.deepEqual((await app.getSnapshot()).withoutBreakdown, { steam: [A], lis: [] });
  await app.scan([A]);
  assert.deepEqual((await app.getSnapshot()).withoutBreakdown.steam, []);
});

test("old results whose shared price no longer matches the total show no breakdown", async () => {
  const world = await createWorld();
  await world.boot().scan([A, B]);
  const { valuations, unrecorded, ...older } = JSON.parse(await world.read("last_scan.json"));
  older.inventories = Object.fromEntries(
    [A, B].map((id, index) => [id, { assets_count: 1, item_types: 1, name_counts: { [`Case ${"AB"[index]}`]: 1 } }]),
  );
  older.steamPrices["Case A"].price = 2;
  await world.write("last_scan.json", JSON.stringify(older));

  const app = world.boot();
  assert.equal((await rowOf(app, A)).total_value_usd, 100);
  assert.deepEqual(await itemNames(app, A), []);
  assert.deepEqual(await itemNames(app, B), ["Case B"]);
  assert.deepEqual((await app.getSnapshot()).withoutBreakdown.steam, [A]);
});

for (const [title, change] of [
  ["a removal that was saved is reported as done even if old results cannot be cleared", (app: Backend) => app.deleteAccount(A)],
  ["a SteamID64 change writes nothing if the new account cannot start empty", (app: Backend) =>
    app.updateAccount(A, { nickname: "moved", id64: "76561198000000009" })],
] as const) {
  test(title, async () => {
    const world = await createWorld();
    const app = world.boot();
    await app.scan([A]);
    await readOnly(world, "last_scan.json", true);
    // A new SteamID64 needs empty results of its own first, so only a removal can half succeed.
    const done = await change(app).then(
      (accounts) => accounts.map((account) => account.id64),
      (error: Error) => error,
    );
    await readOnly(world, "last_scan.json", false);

    if (title.startsWith("a removal")) {
      assert.ok(Array.isArray(done) && !done.includes(A), String(done));
      assert.ok((await app.getNotices()).some((notice) => /could not be cleared/.test(notice)));
    } else {
      // Nothing was written, and the error says so by leaving the list as it was.
      assert.ok(done instanceof Error);
      assert.ok((await app.getAccounts()).some((account) => account.id64 === A));
    }
  });
}

test("old results do not return when a removed SteamID64 is added again", async () => {
  const world = await createWorld();
  await world.boot().scan([A]);
  const app = world.boot();
  await readOnly(world, "last_scan.json", true);
  await app.deleteAccount(A).catch(() => {});
  // While old results cannot be cleared, the ID is not listed again.
  await assert.rejects(app.addAccount({ nickname: "again", id64: A }));
  assert.ok((await app.getAccounts()).every((account) => account.id64 !== A));
  await readOnly(world, "last_scan.json", false);

  const restarted = world.boot();
  await restarted.addAccount({ nickname: "again", id64: A });
  assert.deepEqual([(await rowOf(restarted, A)).scanned_at, await itemNames(restarted, A)], [null, []]);
});

test("adding a listed SteamID64 again is refused without touching its results", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([A]);
  await assert.rejects(app.addAccount({ nickname: "twin", id64: A }));
  assert.deepEqual([(await rowOf(app, A)).total_value_usd, await itemNames(app, A)], [100, ["Case A"]]);
});

const legacyPoint = (day: number) => ({ ts: `2025-12-0${day}T00:00:00.000Z`, total: day, items: 1, accounts: { [A]: day } });
const backups = async (world: World) =>
  (await world.files()).filter((file) => file.startsWith("scan_history.json.before-upgrade"));

test("every upgrade from an earlier version keeps its own copy, also after a rollback", async () => {
  const world = await createWorld();
  const first = JSON.stringify([legacyPoint(1)]);
  await world.write("scan_history.json", first);
  await world.boot().scan([A]);
  await world.boot().getSnapshot();
  await world.boot().getHistory();
  assert.equal((await backups(world)).length, 1, "restarts add no copies");

  // An earlier version runs again and appends its own point.
  const rolledBack = JSON.stringify([...JSON.parse(await world.read("scan_history.json")), legacyPoint(2)]);
  await world.write("scan_history.json", rolledBack);
  await world.boot().getHistory();

  const copies = await Promise.all((await backups(world)).map((file) => world.read(file)));
  assert.deepEqual(copies.sort(), [first, rolledBack].sort());
});

test("two scans at the same clock time are two history points, also after restart", async () => {
  const world = await createWorld();
  const app = world.boot();
  const at = world.clock.now;
  await app.scan([A]);
  world.clock.now = at;
  await app.scan([B]);

  const history = await world.boot().getHistory();
  assert.equal(history.length, 2);
  assert.equal(new Set(history.map((point) => point.id)).size, 2);
});

test("a point saved without an id is not added a second time", async () => {
  const world = await createWorld();
  await world.boot().scan([A]);
  const results = JSON.parse(await world.read("last_scan.json"));
  const history = JSON.parse(await world.read("scan_history.json"));
  // As version 0.2.0 wrote both files.
  delete results.unrecorded[0].id;
  delete history[0].id;
  await writeFile(path.join(world.dir, "last_scan.json"), JSON.stringify(results));
  await world.write("scan_history.json", JSON.stringify(history));

  const app = world.boot();
  await app.getSnapshot();
  world.clock.now += HOUR;
  await app.scan([A]);
  assert.equal((await app.getHistory()).length, 2);
});

test("saved rows keep the two fields version 0.2.0 requires, though nothing reads them", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan([A]);
  const saved = JSON.parse(await world.read("last_scan.json")).rows[A];
  assert.deepEqual([saved.change_percent, saved.previous_total_value_usd], [0, 0]);
});
