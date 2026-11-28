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
  isFiniteNumber(value.items) &&
  (value.approx === undefined || isDates(value.approx)) &&
  (value.lis === undefined || isSeries(value.lis)) &&
  isSeries(value);

export const decodeHistory = (raw: unknown): Decoded<HistoryEntry[]> => {
  if (!Array.isArray(raw)) {
    throw new Error("expected a list of scans");
  }
  const entries = raw.filter(isEntry);
  return { value: entries, lossy: entries.length !== raw.length, upgrade: entries.some((entry) => !entry.v) };
};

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
        points.filter((point) => !entries.some((entry) => entry.v === 2 && entry.ts === point.ts));
      if (missingFrom(await store.load()).length) {
        await store.update((entries) => [...entries, ...missingFrom(entries)].slice(-MAX_ENTRIES));
      }
    },
  };
};

export type HistoryStore = ReturnType<typeof createHistoryStore>;
