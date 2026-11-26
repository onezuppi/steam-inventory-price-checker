import { roundCents, sum } from "../../shared/money";
import type { AccountStats } from "../../shared/types";
import { currency, dateTime } from "./format";
import type { Provider } from "./itemSort";

export interface Amount {
  /** null: there is data, but no value at this provider's prices. */
  value: number | null;
  /** The value is only a lower bound. */
  atLeast: boolean;
}

const ZERO: Amount = { value: 0, atLeast: false };

const hasData = (row: AccountStats) => row.scanned_at !== null || row.lis !== null;

/** Never borrows the other provider's number. */
export const rowAmount = (row: AccountStats | undefined, provider: Provider): Amount => {
  if (!row || !hasData(row)) {
    return ZERO;
  }
  if (provider === "steam") {
    return { value: row.total_value_usd, atLeast: !row.complete };
  }
  return row.lis ? { value: row.lis.total, atLeast: !row.lis.complete } : { value: null, atLeast: false };
};

export const scopeAmount = (rows: AccountStats[], provider: Provider): Amount => {
  const amounts = rows.filter(hasData).map((row) => rowAmount(row, provider));
  if (!amounts.length) {
    return ZERO;
  }
  const values = amounts.flatMap((amount) => (amount.value === null ? [] : [amount.value]));
  if (!values.length) {
    return { value: null, atLeast: false };
  }
  return {
    value: roundCents(sum(values)),
    atLeast: values.length < amounts.length || amounts.some((amount) => amount.atLeast),
  };
};

export const formatAmount = ({ value, atLeast }: Amount): string => {
  if (value === null) {
    return "-";
  }
  return atLeast ? `≥ ${currency.format(value)}` : currency.format(value);
};

const oldest = (dates: (string | null | undefined)[]): string | null => {
  const [first] = dates.filter((date): date is string => Boolean(date)).sort();
  return first ? dateTime.format(new Date(first)) : null;
};

const steamNotes = (rows: AccountStats[]): string[] => {
  if (rows.some((row) => row.pending_types > 0)) {
    return ["Steam prices are still loading, so this value will change."];
  }
  const notes: string[] = [];
  if (rows.some((row) => hasData(row) && !row.complete)) {
    notes.push("Incomplete: some items or Steam prices are missing, so this is a lower bound.");
  }
  const stale = oldest(rows.map((row) => row.stale_since));
  if (stale) {
    notes.push(`Uses earlier Steam prices from ${stale} that could not be refreshed. Not saved to history.`);
  }
  const unlisted = oldest(rows.map((row) => row.approx_since));
  if (unlisted) {
    notes.push(
      `Approximate: Steam no longer lists a price for some items. Their last known price is counted, ` +
        `the oldest from ${unlisted}.`,
    );
  }
  if (rows.some((row) => row.legacy)) {
    notes.push(
      "Includes a value from an earlier version or restored from history alone: its completeness is unknown. " +
        "Scan again to confirm it.",
    );
  }
  return notes;
};

const lisNotes = (rows: AccountStats[], unlistedTypes: number): string[] => {
  const missing = rows.filter((row) => hasData(row) && !row.lis).length;
  const notes: string[] = [];
  if (missing) {
    const subject = missing === 1 ? "1 account has" : `${missing} accounts have`;
    notes.push(`${subject} no LIS-SKINS value yet. Scan again to include ${missing === 1 ? "it" : "them"}.`);
  }
  const staleList = oldest(rows.map((row) => row.lis?.stale_since));
  if (staleList) {
    notes.push(`Uses an earlier LIS-SKINS list from ${staleList} that could not be refreshed. Not saved to history.`);
  }
  const kept = oldest(rows.map((row) => (row.lis_stale ? row.lis?.scanned_at : null)));
  if (kept) {
    notes.push(`The latest attempt gave no new LIS-SKINS value, so one from ${kept} is shown.`);
  }
  if (rows.some((row) => row.lis && !row.lis.complete)) {
    notes.push("Incomplete: an inventory or the LIS-SKINS list was not read in full, so this is a lower bound.");
  }
  if (unlistedTypes) {
    notes.push(`${unlistedTypes} item types have no LIS-SKINS price and are not counted.`);
  }
  return notes;
};

/** Everything a reader must know before trusting the value on screen. */
export const valuationNotes = (rows: AccountStats[], provider: Provider, unlistedTypes: number): string[] =>
  provider === "steam" ? steamNotes(rows) : lisNotes(rows, unlistedTypes);
