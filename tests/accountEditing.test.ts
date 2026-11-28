import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { ACCOUNTS, createWorld, rowOf } from "./support/harness";

const NEW_ID = "76561198000000009";

test("D: renaming keeps results and history", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  await app.updateAccount(IDS[0], { nickname: "renamed", id64: IDS[0] });

  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.nickname, row.total_value_usd], ["renamed", 100]);
  assert.equal((await app.getAccountItems(IDS[0])).length, 1);
});

test("D: delete removes saved results and leaves the history file untouched", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  const history = await world.read("scan_history.json");
  await app.deleteAccount(IDS[0]);

  assert.equal((await app.getAccounts()).length, 2);
  assert.equal((await app.getStats()).summary.totalValue, 100);
  const { rows, valuations } = JSON.parse(await world.read("last_scan.json"));
  assert.deepEqual([IDS[0] in rows, IDS[0] in valuations], [false, false]);
  assert.equal(await world.read("scan_history.json"), history);
});

test("D: an account added again does not get its old value back from history", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  await app.deleteAccount(IDS[0]);
  await app.addAccount({ nickname: "again", id64: IDS[0] });

  for (const booted of [app, world.boot()]) {
    const row = await rowOf(booted, IDS[0]);
    assert.deepEqual([row.scanned_at, row.total_value_usd], [null, 0]);
    assert.equal((await booted.getStats()).summary.totalValue, 100);
  }
});

test("D: changing back to an earlier SteamID64 starts it empty", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  await app.updateAccount(IDS[0], { nickname: "acc1", id64: NEW_ID });
  await app.updateAccount(NEW_ID, { nickname: "acc1", id64: IDS[0] });

  assert.equal((await rowOf(app, IDS[0])).scanned_at, null);
});

test("D: changing the SteamID64 drops results that belonged to the old one", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  await app.updateAccount(IDS[0], { nickname: "acc1", id64: NEW_ID });

  assert.equal((await rowOf(app, NEW_ID)).scanned_at, null);
  const { rows, valuations } = JSON.parse(await world.read("last_scan.json"));
  assert.deepEqual([IDS[0] in rows, IDS[0] in valuations], [false, false]);
});

test("D: edits are validated", async () => {
  const world = await createWorld();
  const app = world.boot();
  await assert.rejects(app.updateAccount(IDS[0], { nickname: "", id64: IDS[0] }), /nickname/);
  await assert.rejects(app.updateAccount(IDS[0], { nickname: "a", id64: "../abc" }), /Invalid SteamID64/);
  await assert.rejects(app.updateAccount(IDS[0], { nickname: "a", id64: IDS[1] }), /already added/);
  await assert.rejects(app.addAccount({ nickname: "a", id64: IDS[1] }), /already added/);
  await assert.rejects(app.deleteAccount(NEW_ID), /no longer exists/);
  assert.deepEqual((await app.getAccounts()).map((account) => account.id64), [...IDS]);
});

test("D: an account deleted during a scan is not brought back by that scan", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  world.steam.hold.on(`/inventory/${IDS[1]}`);
  const scan = app.scan();
  await world.steam.hold.reached();
  await app.deleteAccount(IDS[0]);
  world.steam.hold.release();
  await scan;

  const { rows, valuations } = JSON.parse(await world.read("last_scan.json"));
  assert.deepEqual([IDS[0] in rows, IDS[0] in valuations], [false, false]);
  assert.deepEqual(Object.keys((await app.getHistory()).at(-1)?.accounts ?? {}), [IDS[1], IDS[2]]);
});

test("K: a repeated SteamID64 is counted once, and the file is backed up and reported", async () => {
  const original = [...ACCOUNTS, { nickname: "again", id64: IDS[0] }];
  const world = await createWorld(original);
  const app = world.boot();
  await app.scan();

  assert.equal((await app.getStats()).summary.totalValue, 200);
  assert.equal((await app.getAccounts()).length, 3);
  assert.equal(await world.read("accounts.json"), JSON.stringify(original), "reading rewrites nothing");
  assert.ok((await app.getNotices()).some((notice) => /more than once.*again/.test(notice)));
  const backup = (await world.files()).find((name) => name.startsWith("accounts.json.corrupt-"));
  assert.equal(await world.read(backup ?? ""), JSON.stringify(original));
});

test("L: an account added while profiles are loading is not lost", async () => {
  const world = await createWorld();
  world.steam.hold.on("/profiles/");
  const app = world.boot();
  const refresh = app.refreshAccountProfiles([IDS[0]]);
  await world.steam.hold.reached();
  await app.addAccount({ nickname: "late", id64: NEW_ID });
  world.steam.hold.release();

  assert.equal(await refresh, false);
  assert.equal((await app.getAccounts()).length, 4);
});
