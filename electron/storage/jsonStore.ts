import path from "node:path";
import { writeFileAtomic } from "./atomicWrite";
import type { Decoded } from "./decode";
import { readJsonFile } from "./jsonFile";
import type { Notices } from "./notices";
import { createSerialQueue } from "./serialQueue";

export interface JsonStore<T> {
  load(): Promise<T>;
  save(value: T): Promise<void>;
  /** Reads, changes and writes as one step: concurrent updates cannot lose each other. */
  update(change: (current: T) => T | Promise<T>): Promise<T>;
}

export interface JsonStoreOptions<T> {
  file: string;
  decode: (raw: unknown) => Decoded<T>;
  empty: () => T;
  notices: Notices;
  indent?: number;
  /** What is written for a value, when that is more than the value itself. */
  encode?: (value: T) => unknown;
}

/** An app-owned JSON document, cached in memory and written atomically. */
export const createJsonStore = <T>(options: JsonStoreOptions<T>): JsonStore<T> => {
  const { file, decode, empty, notices, indent, encode = (value: T) => value } = options;
  const queue = createSerialQueue();
  let cached: Promise<T> | null = null;

  const read = async (): Promise<T> => {
    const result = await readJsonFile(file, decode);
    const name = path.basename(file);
    if (result.status === "missing") {
      return empty();
    }
    if (result.status === "corrupt") {
      notices.add(`${name} was damaged and has been reset. The original is saved as ${result.backupPath}`);
      return empty();
    }
    if (result.upgradeBackupPath) {
      notices.add(
        `${name} comes from an earlier version. Its values are kept and marked as unverified. ` +
          `A copy of the original is saved as ${result.upgradeBackupPath}`,
      );
    }
    if (result.backupPath) {
      notices.add(`${name} was partly damaged. Readable data was kept; the original is saved as ${result.backupPath}`);
    }
    return result.value;
  };

  const load = (): Promise<T> => {
    cached ??= read().catch((error) => {
      cached = null;
      throw error;
    });
    return cached;
  };

  const update = (change: (current: T) => T | Promise<T>): Promise<T> =>
    queue(async () => {
      // Loading first guarantees a damaged file was backed up before it is replaced.
      const next = await change(await load());
      await writeFileAtomic(file, JSON.stringify(encode(next), null, indent));
      // Only what is on disk is ever shown.
      cached = Promise.resolve(next);
      return next;
    });

  return { load, update, save: async (value) => void (await update(() => value)) };
};
