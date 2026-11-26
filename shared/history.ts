import type { HistoryEntry } from "./types";

/**
 * Older versions recorded a $0 point with no accounts when a first scan failed.
 * Such a point holds no data. It stays in the file but is ignored when reading.
 * A real zero (an empty inventory) lists its account.
 */
export const hasData = (entry: HistoryEntry): boolean =>
  Object.keys(entry.accounts).length > 0 || Object.keys(entry.lis?.accounts ?? {}).length > 0;
