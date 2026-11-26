import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Backend, createTestBackend } from "./backend";
import { createFakeSteam, FakeSteam, IDS } from "./fakeSteam";
import { createTempDir } from "./tempDir";

export const ACCOUNTS = IDS.map((id64, index) => ({ nickname: `acc${index + 1}`, id64 }));

export interface World {
  dir: string;
  steam: FakeSteam;
  clock: { now: number };
  /** Every delay the app asked for. The fake clock jumps over them. */
  sleeps: number[];
  /** Delays at least this long never end unless the scan is cancelled. */
  freezeSleeps: { from: number };
  /** A fresh backend over the same directory is what an app restart looks like. */
  boot(): Backend;
  read(file: string): Promise<string>;
  write(file: string, content: string): Promise<void>;
  files(): Promise<string[]>;
}

export const createWorld = async (accounts: unknown = ACCOUNTS): Promise<World> => {
  const dir = await createTempDir();
  await writeFile(path.join(dir, "accounts.json"), JSON.stringify(accounts));
  const steam = createFakeSteam();
  const clock = { now: Date.parse("2026-01-01T00:00:00Z") };
  const sleeps: number[] = [];
  const freezeSleeps = { from: Infinity };
  const sleep = (ms: number, signal?: AbortSignal) => {
    sleeps.push(ms);
    if (signal?.aborted) {
      return Promise.reject(new Error("aborted"));
    }
    if (ms >= freezeSleeps.from) {
      return new Promise<void>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    }
    clock.now += ms;
    return Promise.resolve();
  };
  return {
    dir,
    steam,
    clock,
    sleeps,
    freezeSleeps,
    boot: () => createTestBackend({ dir, fetch: steam.fetch, now: () => clock.now, sleep }),
    read: (file) => readFile(path.join(dir, file), "utf-8"),
    write: (file, content) => writeFile(path.join(dir, file), content),
    files: () => readdir(dir),
  };
};

export const rowOf = async (app: Backend, id64: string) => {
  const row = (await app.getStats()).rows.find((entry) => entry.id64 === id64);
  if (!row) {
    throw new Error(`no row for ${id64}`);
  }
  return row;
};
