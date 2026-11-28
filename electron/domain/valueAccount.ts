import { percentChange } from "../../shared/money";
import type { AccountStats, LisValue } from "../../shared/types";
import { confirmedLis, confirmedSteam } from "./confirmed";
import { approxSince, linesTotal, priceLines, staleSince, unpricedTypes } from "./lines";
import type { AccountValuation, InventorySnapshot, PriceBook } from "./results";

/** "provisional" is a look at a running scan; the others are what gets saved. */
export type ScanMode = "provisional" | "final" | "cancelled";

export interface ValuationInput {
  previous: AccountStats;
  previousLines?: AccountValuation;
  snapshot: InventorySnapshot;
  prices: PriceBook;
  /** Item types whose Steam price is still unknown (as opposed to Steam having none). */
  unknownTypes: number;
  pendingTypes: number;
  /** null when no LIS-SKINS list could be loaded. staleSince dates a list that could not be refreshed. */
  lisList: { staleSince: string | null } | null;
  /** Some item is missing from the list only because rows of the list are damaged. */
  lisDoubtful: boolean;
  mode: ScanMode;
  scannedAt: string;
}

export interface Valuation {
  row: AccountStats;
  lines: AccountValuation;
  /** Which providers got a new confirmed value that history may record as observed. */
  recorded: { steam: boolean; lis: boolean };
}

const lisPart = (input: ValuationInput) => {
  const { previous, snapshot, prices, scannedAt, lisList } = input;
  const kept = { lis: previous.lis, lis_stale: previous.lis !== null, lines: input.previousLines?.lis ?? {} };
  // An empty inventory is worth nothing whatever the price list says.
  if (!lisList && snapshot.item_types > 0) {
    return kept;
  }
  const complete = !snapshot.incomplete && !input.lisDoubtful;
  // A value that is only a lower bound never replaces a complete one.
  if (!complete && previous.lis?.complete) {
    return kept;
  }
  const lines = priceLines(snapshot, prices.lisPrices);
  const lis: LisValue = {
    total: linesTotal(lines),
    scanned_at: scannedAt,
    unlisted_types: unpricedTypes(lines),
    complete,
    // The whole list is old, so what it does not list is old information too.
    stale_since: snapshot.item_types > 0 ? (lisList?.staleSince ?? null) : null,
  };
  return { lis, lis_stale: false, lines };
};

const steamPart = (input: ValuationInput, complete: boolean) => {
  const { previous, snapshot, prices, scannedAt } = input;
  const lines = priceLines(snapshot, prices.steamPrices);
  const total = linesTotal(lines);
  const stale_since = staleSince(lines, scannedAt);
  const baseline = confirmedSteam(previous) ?? 0;
  const comparable = complete && !stale_since && (previous.scanned_at === null || confirmedSteam(previous) !== null);
  const row = {
    scanned_at: scannedAt,
    complete,
    stale_since,
    approx_since: approxSince(lines, scannedAt),
    legacy: false,
    total_value_usd: total,
    previous_total_value_usd: baseline,
    change_percent: comparable ? percentChange(baseline, total) : 0,
    missing_prices: unpricedTypes(lines),
  };
  return { row, lines };
};

const problemOf = ({ snapshot, unknownTypes }: ValuationInput): string | null => {
  if (snapshot.incomplete) {
    return snapshot.incomplete;
  }
  return unknownTypes
    ? `Steam prices are incomplete: ${unknownTypes} of ${snapshot.item_types} item types have no price`
    : null;
};

export const valueAccount = (input: ValuationInput): Valuation => {
  const { previous, snapshot, mode, scannedAt } = input;
  const complete = !snapshot.incomplete && input.unknownTypes === 0;
  const keepPrevious = !complete && previous.scanned_at !== null && previous.complete;
  const steam = keepPrevious ? null : steamPart(input, complete);
  const { lis, lis_stale, lines: lisLines } = lisPart(input);
  const row: AccountStats = {
    ...previous,
    ...steam?.row,
    lis,
    lis_stale,
    // Facts about the newest inventory.
    assets_count: snapshot.assets_count,
    item_types: snapshot.item_types,
    pending_types: input.pendingTypes,
    ok: complete,
    // A newer inventory exists that the shown value does not describe.
    superseded: keepPrevious,
    error: mode === "final" ? problemOf(input) : null,
  };
  // Cancelling is not a failure: an account it interrupted keeps the status it had.
  if (mode === "cancelled" && keepPrevious) {
    row.ok = previous.ok;
    row.error = previous.error;
  } else if (mode === "cancelled" && snapshot.incomplete) {
    row.error = snapshot.incomplete;
  }
  const saved = mode !== "provisional";
  return {
    row,
    lines: { steam: steam?.lines ?? input.previousLines?.steam ?? {}, lis: lisLines },
    recorded: {
      steam: saved && row.scanned_at === scannedAt && confirmedSteam(row) !== null,
      lis: saved && row.lis?.scanned_at === scannedAt && confirmedLis(row) !== null,
    },
  };
};
