export interface AccountEntry {
  nickname: string;
  id64: string;
  steam_name?: string;
  avatar_url?: string;
}

export interface ProgressFrame {
  stage: "idle" | "inventory" | "pricing" | "finished" | "error";
  message: string;
  completedAccounts: number;
  totalAccounts: number;
  processedItems: number;
  totalItems: number;
  errors: string[];
}

export interface AccountStats {
  nickname: string;
  steam_name: string;
  avatar_url: string;
  id64: string;
  ok: boolean;
  total_value_usd: number;
  previous_total_value_usd: number;
  change_percent: number;
  assets_count: number;
  item_types: number;
  missing_prices: number;
  error?: string | null;
}

export interface SummaryPayload {
  totalValue: number;
  totalAccounts: number;
  okAccounts: number;
  errorAccounts: number;
  missingPriceEntries: number;
  totalItems: number;
  changePercent: number;
  lastUpdated: string;
}

export interface ItemAccountBreakdown {
  id64: string;
  nickname: string;
  amount: number;
  total: number;
  lisTotal?: number;
}

export interface ItemRow {
  name: string;
  amount: number;
  price: number;
  steamPrice: number;
  lisPrice: number;
  pricePercentOfSteam: number | null;
  total: number;
  lisTotal: number;
  accountCount: number;
  accounts: ItemAccountBreakdown[];
  priceSource?: string;
  priceUpdatedAt?: string | null;
  priceStale?: boolean;
  marketUrl?: string;
  marketCount?: number | null;
}

export interface HistoryEntry {
  ts: string;
  total: number;
  items: number;
  accounts: Record<string, number>;
}
