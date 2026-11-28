import { roundCents, sum } from "../../shared/money";
import type { HistoryEntry, HistorySeries } from "../../shared/types";
import type { Provider } from "./itemSort";

export type Range = "7d" | "30d" | "all";

export const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "7d", label: "7d", days: 7 },
  { id: "30d", label: "30d", days: 30 },
  { id: "all", label: "All", days: Infinity },
];

const DAY_MS = 86_400_000;
const SCAN_ROWS_LIMIT = 30;

export interface ScopePoint {
  ts: string;
  value: number;
  items: number;
  /** Which accounts the value is made of. */
  coverage: string;
  covered: number;
  /** How many accounts the view asks about. */
  listed: number;
  /** Written by an earlier version: whether it was complete is unknown. */
  legacy: boolean;
  /** Date of the oldest unlisted price in the value, or null when it is not approximate. */
  approxSince: string | null;
}

/** Only confirmed values of the same accounts can be compared. */
export const comparable = (a: ScopePoint, b: ScopePoint): boolean =>
  !a.legacy && !b.legacy && a.coverage === b.coverage;

/**
 * "All accounts" covers the accounts listed now, so deleting one does not look like a loss.
 * A point may cover only some of them; it says which, and null means none.
 */
const seriesPoint = (series: HistorySeries, wanted: string[]) => {
  const ids = wanted.filter((id) => Object.hasOwn(series.accounts, id)).sort();
  return ids.length
    ? {
        value: roundCents(sum(ids.map((id) => series.accounts[id]))),
        coverage: ids.join(","),
        covered: ids.length,
        listed: wanted.length,
      }
    : null;
};

/** One point per recorded scan that has a value for this scope at this provider's prices. */
export const scopeHistory = (
  history: HistoryEntry[],
  scope: string,
  provider: Provider,
  listed: string[],
): ScopePoint[] =>
  history.flatMap((entry) => {
    const series = provider === "lis" ? entry.lis : entry;
    const point = series ? seriesPoint(series, scope === "all" ? listed : [scope]) : null;
    if (!point) {
      return [];
    }
    const approximate = provider === "steam" ? (entry.approx ?? {}) : {};
    const dates = point.coverage.split(",").flatMap((id) => (Object.hasOwn(approximate, id) ? [approximate[id]] : []));
    const approxSince = dates.sort()[0] ?? null;
    return [{ ts: entry.ts, items: entry.items, legacy: !entry.v, approxSince, ...point }];
  });

const emptySteamText = (hasHistory: boolean, isAll: boolean) => {
  if (!hasHistory) {
    const chart = isAll ? "No scans saved yet." : "No scans saved for this account yet.";
    return { chart: `${chart} Every scan from now on is recorded here.`, table: "History starts with your next scan." };
  }
  const none = isAll ? "No saved scan includes any of the listed accounts." : "No saved scan includes this account.";
  return { chart: `${none} Every scan from now on is recorded here.`, table: none };
};

/** `hasHistory` means that some scan is saved, whichever accounts it covered. */
export const emptyHistoryText = (provider: Provider, hasHistory: boolean, isAll: boolean) => {
  if (provider === "steam") {
    return emptySteamText(hasHistory, isAll);
  }
  const subject = isAll ? "any of the listed accounts" : "this account";
  return {
    chart: hasHistory
      ? `No saved scan has a LIS-SKINS value for ${subject}. Scans saved by earlier versions hold only Steam values.`
      : "No scans saved yet. Every scan from now on is recorded here.",
    table: "No LIS-SKINS scans saved for this view yet.",
  };
};

const daysOf = (range: Range) => RANGES.find((entry) => entry.id === range)?.days ?? Infinity;

export const visibleHistory = (points: ScopePoint[], range: Range, now: number): ScopePoint[] => {
  const from = now - daysOf(range) * DAY_MS;
  return points.filter((point) => new Date(point.ts).getTime() >= from);
};

/** What stands in place of the chart while fewer than two points are visible. */
export const chartPlaceholder = (all: ScopePoint[], visible: ScopePoint[], range: Range, emptyText: string) => {
  if (!all.length) {
    return emptyText;
  }
  if (range === "all") {
    return "One scan saved. Run another to draw the line.";
  }
  return visible.length ? `Only one scan in the last ${daysOf(range)} days.` : `No scans in the last ${daysOf(range)} days.`;
};

/** Newest first, each with its change from the scan before. */
export const scanRows = (points: ScopePoint[]) =>
  points
    .map((point, index) => {
      const before = points[index - 1];
      return { ...point, delta: before && comparable(before, point) ? point.value - before.value : null };
    })
    .reverse()
    .slice(0, SCAN_ROWS_LIMIT);
