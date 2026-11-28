import { hasData } from "../../shared/history";
import { roundCents, sum } from "../../shared/money";
import type { AccountStats, HistoryEntry, HistorySeries, SummaryPayload } from "../../shared/types";
import { lisForPoint, steamForPoint } from "./confirmed";

const rowsWithData = (rows: AccountStats[]) => rows.filter((row) => row.scanned_at !== null);

export const totalValue = (rows: AccountStats[]): number =>
  roundCents(sum(rowsWithData(rows).map((row) => row.total_value_usd)));

/**
 * While some counts are unknown (data from an older version), the last recorded
 * item count is a better lower bound than the partial sum.
 */
const totalItems = (rows: AccountStats[], lastRecordedItems: number): number => {
  const known = sum(rows.map((row) => row.assets_count ?? 0));
  return rowsWithData(rows).some((row) => row.assets_count === null) ? Math.max(known, lastRecordedItems) : known;
};

export const buildSummary = (rows: AccountStats[], lastUpdated: string, history: HistoryEntry[]): SummaryPayload => {
  const last = history.filter(hasData).at(-1);
  return {
    totalValue: totalValue(rows),
    totalAccounts: rows.length,
    okAccounts: rows.filter((row) => row.ok).length,
    errorAccounts: rows.filter((row) => row.error !== null).length,
    missingPriceEntries: sum(rowsWithData(rows).map((row) => row.missing_prices)),
    totalItems: totalItems(rows, last?.items ?? 0),
    lastUpdated: lastUpdated || last?.ts || "",
  };
};

/**
 * A point covers exactly the accounts with a value fit for it: those just observed, and those
 * not touched whose recent observation still stands. `total` exists only when that is every
 * listed account, so an account that cannot be valued never blocks recording the others.
 */
const buildSeries = (
  rows: AccountStats[],
  valueOf: (row: AccountStats) => number | null,
): HistorySeries => {
  const values = rows.flatMap((row) => {
    const value = valueOf(row);
    return value === null ? [] : [[row.id64, value] as const];
  });
  return {
    total: values.length < rows.length ? null : roundCents(sum(values.map(([, value]) => value))),
    accounts: Object.fromEntries(values),
  };
};

/** Which of the covered Steam values rest on a price Steam no longer lists, and from when. */
const approximations = (rows: AccountStats[], covered: Record<string, number>): Pick<HistoryEntry, "approx"> => {
  const dated = rows.flatMap((row) =>
    row.approx_since && Object.hasOwn(covered, row.id64) ? [[row.id64, row.approx_since] as const] : [],
  );
  return dated.length ? { approx: Object.fromEntries(dated) } : {};
};

export interface Recorded {
  steam: boolean;
  lis: boolean;
}

/** null when the scan observed nothing that may be recorded. */
export const buildHistoryEntry = (
  rows: AccountStats[],
  items: number,
  ts: string,
  recorded: Recorded,
  /** An account whose reading was cut off: its saved value must not stand for this scan. */
  interrupted: string | null = null,
): HistoryEntry | null => {
  if (!recorded.steam && !recorded.lis) {
    return null;
  }
  const steam = recorded.steam
    ? buildSeries(rows, (row) => (row.id64 === interrupted ? null : steamForPoint(row, ts)))
    : { total: null, accounts: {} };
  const lis = recorded.lis ? { lis: buildSeries(rows, (row) => (row.id64 === interrupted ? null : lisForPoint(row, ts))) } : {};
  return { v: 2, ts, items, ...steam, ...approximations(rows, steam.accounts), ...lis };
};
