import type { AccountStats } from "../../shared/types";
import type { PriceBook, ScanResults } from "../domain/results";
import { failedRow } from "../domain/rows";
import type { Recorded } from "../domain/totals";
import { ScanMode, valueAccount } from "../domain/valueAccount";
import { applyPrices, ScanSession } from "./session";

const countUnknown = (names: string[], session: ScanSession, prices: PriceBook, mode: ScanMode): number =>
  names.filter((name) => {
    const state = session.priceStates.get(name) ?? "pending";
    if (state === "resolved") {
      return false;
    }
    const priced = (prices.steamPrices[name]?.price ?? 0) > 0;
    // While running, a known price stands in. After a cancel, a price never refreshed does not.
    return state === "pending" && mode === "cancelled" ? true : !priced;
  }).length;

const lisListOf = ({ lisList }: ScanSession) =>
  lisList ? { staleSince: lisList.stale ? new Date(lisList.fetchedAt).toISOString() : null } : null;

const mergeRow = (
  row: AccountStats,
  saved: ScanResults,
  session: ScanSession,
  prices: PriceBook,
  mode: ScanMode,
) => {
  const previousLines = Object.hasOwn(saved.valuations, row.id64) ? saved.valuations[row.id64] : undefined;
  const unchanged = { row, lines: previousLines, recorded: { steam: false, lis: false } };
  const attempt = session.relisted.has(row.id64) ? undefined : session.fetched.get(row.id64);
  if (!attempt) {
    return unchanged;
  }
  const { snapshot, error } = attempt;
  if (!snapshot) {
    return { ...unchanged, row: failedRow(row, error ?? "inventory unavailable") };
  }
  const names = Object.keys(snapshot.name_counts);
  const pending = names.filter((name) => (session.priceStates.get(name) ?? "pending") === "pending");
  return valueAccount({
    previous: row,
    previousLines,
    snapshot,
    prices,
    unknownTypes: countUnknown(names, session, prices, mode),
    pendingTypes: mode === "provisional" ? pending.length : 0,
    lisList: lisListOf(session),
    lisDoubtful: names.some((name) => session.lisDoubtful.has(name)),
    mode,
    scannedAt: session.scannedAt,
  });
};

/**
 * Lays a scan over the saved results. `rows` must be built from the accounts that exist now,
 * so results of an account deleted during the scan are dropped.
 */
export const mergeResults = (saved: ScanResults, rows: AccountStats[], session: ScanSession, mode: ScanMode) => {
  const prices = applyPrices(saved, session);
  const merged = rows.map((row) => mergeRow(row, saved, session, prices, mode));
  const recorded: Recorded = {
    steam: merged.some((entry) => entry.recorded.steam),
    lis: merged.some((entry) => entry.recorded.lis),
  };

  const savedRows = { ...saved.rows };
  const valuations = { ...saved.valuations };
  for (const { row, lines } of merged) {
    if (session.fetched.has(row.id64) && !session.relisted.has(row.id64)) {
      savedRows[row.id64] = row;
      if (lines) {
        valuations[row.id64] = lines;
      }
    }
  }

  const results: ScanResults = {
    ...saved,
    lastUpdated: [...session.fetched.values()].some((attempt) => attempt.snapshot)
      ? session.scannedAt
      : saved.lastUpdated,
    rows: savedRows,
    valuations,
    ...prices,
  };
  return { rows: merged.map((entry) => entry.row), results, recorded };
};
