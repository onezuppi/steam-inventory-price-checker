import path from "node:path";
import type { HistoryEntry, HistorySeries } from "../../shared/types";
import { Decoded, isDateText, isFiniteNumber, isRecord } from "./decode";
import { createJsonStore } from "./jsonStore";
import type { Notices } from "./notices";

const MAX_ENTRIES = 2000;

const isSeries = (value: unknown): value is HistorySeries =>
  isRecord(value) &&
  (value.total === null || isFiniteNumber(value.total)) &&
  isRecord(value.accounts) &&
  Object.values(value.accounts).every(isFiniteNumber);

const isDates = (value: unknown): boolean => isRecord(value) && Object.values(value).every(isDateText);

const isEntry = (value: unknown): value is HistoryEntry =>
  isRecord(value) &&
  isDateText(value.ts) &&
  (value.v === undefined || value.v === 2) &&
  (value.id === undefined || typeof value.id === "string") &&
  isFiniteNumber(value.items) &&
  (value.approx === undefined || isDates(value.approx)) &&
  (value.lis === undefined || isSeries(value.lis)) &&
  isSeries(value);

export const decodeHistory = (raw: unknown): Decoded<HistoryEntry[]> => {
  if (!Array.isArray(raw)) {
    throw new Error("expected a list of scans");
  }
  const entries = raw.filter(isEntry);
  // An earlier version wrote last, first install or rollback, if the newest point is its own.
  const newest = entries.at(-1);
  return { value: entries, lossy: entries.length !== raw.length, upgrade: newest !== undefined && !newest.v };
};

/** Whether two records are one point. Versions up to 0.2.0 gave points no id. */
export const samePoint = (a: HistoryEntry, b: HistoryEntry): boolean =>
  a.id && b.id ? a.id === b.id : a.v === 2 && b.v === 2 && a.ts === b.ts;

export const createHistoryStore = (userDataDir: string, notices: Notices) => {
  const store = createJsonStore<HistoryEntry[]>({
    file: path.join(userDataDir, "scan_history.json"),
    decode: decodeHistory,
    empty: () => [],
    notices,
  });
  return {
    getAll: async () => [...(await store.load())],
    /** Adds the points the file does not hold yet, so it is safe to repeat. */
    async appendMissing(points: HistoryEntry[]) {
      const missingFrom = (entries: HistoryEntry[]) =>
        points.filter((point) => !entries.some((entry) => samePoint(entry, point)));
      if (missingFrom(await store.load()).length) {
        await store.update((entries) => [...entries, ...missingFrom(entries)].slice(-MAX_ENTRIES));
      }
    },
  };
};

export type HistoryStore = ReturnType<typeof createHistoryStore>;
