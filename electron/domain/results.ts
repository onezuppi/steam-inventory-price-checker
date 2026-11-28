import type { AccountStats, HistoryEntry } from "../../shared/types";

export interface InventorySnapshot {
  assets_count: number;
  item_types: number;
  /** market hash name -> amount */
  name_counts: Record<string, number>;
  /** Names of which no copy can be sold on the Steam market. */
  unmarketable?: string[];
  /** The inventory was not read in full, so counts are lower bounds. Says why. */
  incomplete?: string;
}

export interface SteamQuote {
  price: number;
  updatedAt: string | null;
  stale: boolean;
  /** Steam confirmed it lists no price any more; this is the last known one. */
  approximate?: boolean;
}

export interface LisQuote {
  price: number;
  updatedAt: string;
  stale: boolean;
  url: string;
  count: number | null;
}

export interface PriceBook {
  steamPrices: Record<string, SteamQuote>;
  lisPrices: Record<string, LisQuote>;
}

/** One item type of one account, exactly as it was counted into that account's value. */
export interface PricedLine {
  amount: number;
  /** 0 when this value includes no price for the item. */
  price: number;
  pricedAt: string | null;
  /** An earlier price standing in for one that could not be refreshed. */
  stale: boolean;
  /** The last known price of an item Steam no longer lists a price for. */
  approximate?: boolean;
  url?: string;
  count?: number | null;
}

export type ValuationLines = Record<string, PricedLine>;

/**
 * The items behind an account's saved values. Each provider's total is the sum of its lines,
 * so a total and its item list cannot drift apart. The two may come from different scans.
 */
export interface AccountValuation {
  steam: ValuationLines;
  lis: ValuationLines;
}

/** Everything needed to show the latest results again after a restart. */
export interface ScanResults extends PriceBook {
  version: 1;
  lastUpdated: string;
  rows: Record<string, AccountStats>;
  valuations: Record<string, AccountValuation>;
  /**
   * History points saved together with these results but not yet seen in the history file.
   * One write covers both, so a failure in between loses neither.
   */
  unrecorded: HistoryEntry[];
}

export const emptyResults = (): ScanResults => ({
  version: 1,
  lastUpdated: "",
  rows: {},
  valuations: {},
  unrecorded: [],
  steamPrices: {},
  lisPrices: {},
});

export const withoutAccount = (results: ScanResults, id64: string): ScanResults => {
  const { [id64]: _row, ...rows } = results.rows;
  const { [id64]: _valuation, ...valuations } = results.valuations;
  return { ...results, rows, valuations };
};
