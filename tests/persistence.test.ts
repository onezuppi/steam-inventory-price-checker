import assert from "node:assert/strict";
import test from "node:test";
import { IDS } from "./support/fakeSteam";
import { ACCOUNTS, createWorld, World } from "./support/harness";

const backupsOf = async (world: World, file: string) =>
  (await world.files()).filter((name) => name.startsWith(`${file}.corrupt-`));

for (const file of ["scan_history.json", "price_cache.json", "last_scan.json"]) {
  test(`bug 4: a corrupt ${file} is backed up and reported, never silently overwritten`, async () => {
    const world = await createWorld();
    await world.write(file, "{ not json");
    const app = world.boot();
    await app.scan([IDS[0]]);

    const backups = await backupsOf(world, file);
    assert.equal(backups.length, 1);
    assert.equal(await world.read(backups[0]), "{ not json");
    assert.ok((await app.getNotices()).some((notice) => notice.includes(file)));
  });
}

test("bug 4: a history file with some broken entries keeps the good ones and a backup", async () => {
  const world = await createWorld();
  const good = { ts: "2025-12-01T00:00:00.000Z", total: 5, items: 1, accounts: { [IDS[0]]: 5 } };
  await world.write("scan_history.json", JSON.stringify([good, { ts: 1 }]));
  const app = world.boot();

  assert.deepEqual(await app.getHistory(), [good]);
  assert.equal((await backupsOf(world, "scan_history.json")).length, 1);
});

test("a corrupt accounts.json gives a readable error and is left untouched", async () => {
  const world = await createWorld();
  await world.write("accounts.json", "[ broken");
  const app = world.boot();

  await assert.rejects(app.getAccounts(), /accounts\.json is damaged/);
  await assert.rejects(app.addAccount(ACCOUNTS[0]), /accounts\.json is damaged/);
  await assert.rejects(app.scan(), /accounts\.json is damaged/);
  assert.equal(await world.read("accounts.json"), "[ broken");
  assert.equal((await backupsOf(world, "accounts.json")).length, 1);
});

test("bug 6: a new account with a malformed SteamID64 is rejected", async () => {
  const world = await createWorld();
  const app = world.boot();
  for (const id64 of ["../abc", "123", "76561190000000000", "7656119800000000x"]) {
    await assert.rejects(app.addAccount({ nickname: "bad", id64 }), /SteamID64/);
  }
  assert.equal((await app.getAccounts()).length, 3);
});

test("bug 6: stored malformed accounts stay, load, and fail readably without a request", async () => {
  const stored = [...ACCOUNTS, { nickname: "legacy", id64: "../abc" }, { nickname: "", id64: "old" }];
  const world = await createWorld(stored);
  const app = world.boot();
  assert.equal((await app.getAccounts()).length, 5);

  await app.addAccount({ nickname: "new", id64: "76561198000000009" });
  await app.updateAccount("../abc", { nickname: "renamed", id64: "../abc" });
  assert.equal((await app.getAccounts()).length, 6);

  await app.scan(["../abc"]);
  const row = (await app.getStats()).rows.find((entry) => entry.id64 === "../abc");
  assert.match(row?.error ?? "", /Invalid SteamID64/);
  assert.equal(world.steam.requests.some((url) => url.includes("abc")), false);
});
