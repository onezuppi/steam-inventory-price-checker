import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { ensureAccountsFile } from "../electron/storage/accountsLocation";
import { writeFileAtomic } from "../electron/storage/atomicWrite";
import { createHistoryStore } from "../electron/storage/historyStore";
import { createNotices } from "../electron/storage/notices";
import { createWorld } from "./support/harness";
import { createTempDir } from "./support/tempDir";

const layout = async () => {
  const root = await createTempDir();
  const env = {
    isPackaged: true,
    userDataDir: path.join(root, "userData"),
    appDir: path.join(root, "app"),
    exePath: path.join(root, "install", "app.exe"),
  };
  await mkdir(path.dirname(env.exePath), { recursive: true });
  return { root, env };
};

test("atomic write replaces the content and leaves no temporary files", async () => {
  const dir = await createTempDir();
  const file = path.join(dir, "data.json");
  await writeFileAtomic(file, "one");
  await writeFileAtomic(file, "two");
  assert.equal(await readFile(file, "utf-8"), "two");
  assert.deepEqual(await readdir(dir), ["data.json"]);
});

test("a packaged app migrates legacy accounts from the executable folder, once", async () => {
  const { env } = await layout();
  const legacy = path.join(path.dirname(env.exePath), "accounts.json");
  await writeFile(legacy, '[{"nickname":"old","id64":"1"}]');

  const target = await ensureAccountsFile(env);
  assert.equal(target, path.join(env.userDataDir, "accounts.json"));
  assert.equal(await readFile(target, "utf-8"), await readFile(legacy, "utf-8"));

  await writeFile(target, "[]");
  await ensureAccountsFile(env);
  assert.equal(await readFile(target, "utf-8"), "[]");
});

test("in development accounts.json lives in the project directory", async () => {
  const { env } = await layout();
  const target = await ensureAccountsFile({ ...env, isPackaged: false });
  assert.equal(target, path.join(env.appDir, "accounts.json"));
  assert.equal(await readFile(target, "utf-8"), "[]");
});

test("a read error other than a missing file is never treated as empty", async () => {
  const dir = await createTempDir();
  // A directory in the file's place cannot be read as a file.
  await mkdir(path.join(dir, "scan_history.json"));
  const history = createHistoryStore(dir, createNotices());

  await assert.rejects(history.getAll());
  await assert.rejects(history.appendMissing([{ v: 2, ts: "2026-01-01T00:00:00Z", total: 1, items: 1, accounts: {} }]));
  assert.deepEqual(await readdir(dir), ["scan_history.json"]);
});

test("accounts.json with a byte order mark loads normally", async () => {
  const world = await createWorld();
  await world.write("accounts.json", `\uFEFF${await world.read("accounts.json")}`);
  assert.equal((await world.boot().getAccounts()).length, 3);
});

test("reading accounts never rewrites the file", async () => {
  const world = await createWorld();
  const original = '[\n    {"id64": "../abc", "nickname": "x"}\n]\n';
  await world.write("accounts.json", original);
  await world.boot().getStats();
  assert.equal(await world.read("accounts.json"), original);
});
