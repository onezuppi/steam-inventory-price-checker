import type { AccountEntry, AccountStats, ItemBreakdownGaps, ItemRow } from "../../shared/types";
import { buildItemRows } from "./items";
import type { ScanResults, ValuationLines } from "./results";

const isMissing = (value: number, lines: ValuationLines | undefined) => value > 0 && !Object.keys(lines ?? {}).length;

/** Accounts that show a value with no items behind it: it was saved before items were kept per account. */
export const breakdownGaps = (rows: AccountStats[], valuations: ScanResults["valuations"]): ItemBreakdownGaps => {
  const linesOf = (id64: string) => (Object.hasOwn(valuations, id64) ? valuations[id64] : undefined);
  return {
    steam: rows
      .filter((row) => row.scanned_at !== null && isMissing(row.total_value_usd, linesOf(row.id64)?.steam))
      .map((row) => row.id64),
    lis: rows
      .filter((row) => row.lis !== null && isMissing(row.lis.total, linesOf(row.id64)?.lis))
      .map((row) => row.id64),
  };
};

/** The item tables of every view, so switching the view never needs a second, later read. */
export const itemsByScope = (accounts: AccountEntry[], results: ScanResults): Record<string, ItemRow[]> =>
  Object.fromEntries(
    ["all", ...accounts.map((account) => account.id64)].map((scope) => [
      scope,
      buildItemRows(scope, accounts, results),
    ]),
  );
