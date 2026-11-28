export interface AccountEntry {
  nickname: string;
  id64: string;
  steam_name?: string;
  avatar_url?: string;
}

export interface AccountInput {
  nickname: string;
  id64: string;
}

export interface ProgressFrame {
  /** "unsaved": the scan ran but its results could not be written to disk. */
  stage: "idle" | "inventory" | "pricing" | "finished" | "cancelled" | "error" | "unsaved";
  message: string;
  completedAccounts: number;
  totalAccounts: number;
  processedItems: number;
  totalItems: number;
  errors: string[];
  /** Grows whenever the results readable through the API have changed. */
  revision: number;
}

/** An account valued at LIS-SKINS prices. Types without a listing are not part of the total. */
export interface LisValue {
  total: number;
  scanned_at: string;
  unlisted_types: number;
  /** false when the inventory behind it was not read in full. */
  complete: boolean;
  /** Date of the LIS-SKINS list used when it could not be refreshed, otherwise null. */
  stale_since: string | null;
}

export interface AccountStats {
  nickname: string;
  steam_name: string;
  avatar_url: string;
  id64: string;
  /** The latest attempt for this account produced complete data. */
  ok: boolean;
  /** Why the latest attempt failed. null when it succeeded or nothing was attempted. */
  error: string | null;
  /** Time of the Steam data below. null means there is no data for this account yet. */
  scanned_at: string | null;
  /** false means total_value_usd is only a lower bound. */
  complete: boolean;
  /** Item types still waiting for a Steam price. Non-zero only while a scan runs. */
  pending_types: number;
  /** Value at Steam Market prices. */
  total_value_usd: number;
  /** null when unknown: the value comes from history written by an older version. */
  assets_count: number | null;
  item_types: number;
  missing_prices: number;
  lis: LisValue | null;
  /** The latest attempt gave no new LIS-SKINS value, so `lis` is from an earlier one. */
  lis_stale: boolean;
  /** Date of the oldest Steam price standing in for one that could not be refreshed. */
  stale_since: string | null;
  /** Date of the oldest price in the Steam value that Steam no longer lists. */
  approx_since?: string | null;
  /** A later inventory could not be valued, so the shown value is left from before it. */
  superseded?: boolean;
  /** From an earlier version or from history alone: whether the Steam value was complete is unknown. */
  legacy: boolean;
}

export interface SummaryPayload {
  totalValue: number;
  totalAccounts: number;
  okAccounts: number;
  errorAccounts: number;
  missingPriceEntries: number;
  totalItems: number;
  lastUpdated: string;
}

export interface StatsPayload {
  rows: AccountStats[];
  summary: SummaryPayload;
}

export interface ItemAccountBreakdown {
  id64: string;
  nickname: string;
  steamAmount: number;
  lisAmount: number;
}

/** Each provider's side is summed from the lines behind that provider's account values. */
export interface ItemRow {
  name: string;
  steamAmount: number;
  lisAmount: number;
  /** The newest price among the accounts; `...Varies` says that they differ. */
  steamPrice: number;
  lisPrice: number;
  priceVaries: boolean;
  lisPriceVaries: boolean;
  pricePercentOfSteam: number | null;
  total: number;
  lisTotal: number;
  accounts: ItemAccountBreakdown[];
  priceUpdatedAt: string | null;
  priceStale: boolean;
  /** Some copy is counted at the last price before Steam stopped listing one. */
  priceApproximate: boolean;
  steamPriceAt: string | null;
  lisStale: boolean;
  marketUrl: string;
  marketCount: number | null;
}

/** Ids of accounts whose value has no item list behind it, per price provider. */
export interface ItemBreakdownGaps {
  steam: string[];
  lis: string[];
}

/** Everything the headline and the item tables show, read at one moment. */
export interface Snapshot {
  accounts: AccountEntry[];
  stats: StatsPayload;
  /** "all" and every listed SteamID64 -> its item rows. */
  items: Record<string, ItemRow[]>;
  withoutBreakdown: ItemBreakdownGaps;
}

export type UpdateState =
  | { status: "none" }
  | { status: "available" | "downloading" | "ready"; version: string; failed?: boolean };

/** Account values for one price provider at one moment. */
export interface HistorySeries {
  /** null when some listed account is not covered. `accounts` says which ones are. */
  total: number | null;
  accounts: Record<string, number>;
}

/** The top-level series is Steam. `lis` is absent in points that carry no LIS-SKINS data. */
export interface HistoryEntry extends HistorySeries {
  /** Absent in points written by earlier versions, whose completeness is unknown. */
  v?: 2;
  /** Absent in points written by versions up to 0.2.0, which are told apart by `ts`. */
  id?: string;
  ts: string;
  items: number;
  /** Accounts whose Steam value is approximate -> date of its oldest unlisted price. */
  approx?: Record<string, string>;
  lis?: HistorySeries;
}
