import { roundCents } from "../../shared/money";
import type { AccountStats } from "../../shared/types";
import { comparable, ScopePoint } from "./historyView";
import type { Provider } from "./itemSort";
import { Amount, rowAmount, scopeAmount } from "./valuation";

export interface Headline {
  amount: Amount;
  /** null when unknown. */
  assets: number | null;
  delta: number | null;
  deltaPercent: number | null;
  /** There is a previous scan, but it cannot be compared with the last one. */
  coverageChanged: boolean;
}

export interface HeadlineInput {
  isAll: boolean;
  /** Every row for "all accounts", otherwise at most the selected one. */
  rows: AccountStats[];
  totalItems: number;
  /** History of this scope at this provider's prices. */
  points: ScopePoint[];
  provider: Provider;
}

/**
 * Whether the shown values are what the scan behind `point` saw: nothing has failed, been left
 * behind or come from earlier prices, and no account is missing from or newer than the point.
 */
const showsPoint = (rows: AccountStats[], provider: Provider, point: ScopePoint): boolean => {
  const isSteam = provider === "steam";
  // Values from an earlier version are not part of any point recorded by this one.
  const shown = rows.filter((row) => (isSteam ? row.scanned_at !== null && !row.legacy : row.lis !== null));
  const unchanged = shown.every((row) =>
    isSteam ? row.ok && !row.superseded && !row.stale_since : !row.lis_stale && !row.lis?.stale_since,
  );
  const times = shown.map((row) => (isSteam ? row.scanned_at : row.lis?.scanned_at) ?? "");
  return unchanged && shown.length === point.covered && times.sort().at(-1) === point.ts;
};

export const buildHeadline = ({ isAll, rows, totalItems, points, provider }: HeadlineInput): Headline => {
  const last = points.at(-1);
  const previous = points.at(-2);
  const [row] = rows;
  const amount = isAll ? scopeAmount(rows, provider) : rowAmount(row, provider);
  // The change belongs to the last saved scan. It says nothing about any other value.
  const current = scopeAmount(
    rows.filter((entry) => !(provider === "steam" && entry.legacy)),
    provider,
  );
  const isSaved =
    last !== undefined &&
    !current.atLeast &&
    current.value === roundCents(last.value) &&
    showsPoint(rows, provider, last);
  const canCompare = Boolean(last && previous && comparable(previous, last));
  const delta = isSaved && canCompare && last && previous ? last.value - previous.value : null;
  return {
    amount,
    assets: isAll ? totalItems : row ? row.assets_count : 0,
    delta,
    deltaPercent: delta !== null && previous && previous.value > 0 ? (delta / previous.value) * 100 : null,
    coverageChanged: isSaved && Boolean(previous) && !canCompare,
  };
};

/** When the shown data was scanned. History cannot tell: not every scan is recorded. */
export const lastScanAt = (isAll: boolean, rows: AccountStats[], latestOfAll: string): string =>
  isAll ? latestOfAll : (rows[0]?.scanned_at ?? "");

/** Shown in place of the change while there is nothing to compare with. */
export const heroNote = (savedScans: number): string | null =>
  savedScans === 1 ? "First scan saved. Change shows up after the next one." : null;
