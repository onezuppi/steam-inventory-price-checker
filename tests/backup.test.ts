import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { readJsonFile } from "../electron/storage/jsonFile";
import { createTempDir } from "./support/tempDir";

test("a damaged file that is read again does not rewrite its backup", async () => {
  const file = path.join(await createTempDir(), "data.json");
  await fs.writeFile(file, "{ broken");
  const first = await readJsonFile(file, (raw) => ({ value: raw, lossy: false }));
  assert.equal(first.status, "corrupt");
  const backup = first.status === "corrupt" ? first.backupPath : "";
  const old = new Date("2020-01-01T00:00:00.000Z");
  await fs.utimes(backup, old, old);
  await readJsonFile(file, (raw) => ({ value: raw, lossy: false }));
  assert.equal((await fs.stat(backup)).mtime.toISOString(), old.toISOString());
  assert.equal(await fs.readFile(backup, "utf8"), "{ broken");
});
