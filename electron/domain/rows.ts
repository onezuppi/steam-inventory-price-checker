import type { AccountEntry, AccountStats, HistoryEntry } from "../../shared/types";
import type { ProfileSummary } from "../storage/accountsStore";

export const emptyRow = (account: AccountEntry): AccountStats => ({
  nickname: account.nickname,
  steam_name: "",
  avatar_url: "",
  id64: account.id64,
  ok: false,
  error: null,
  scanned_at: null,
  complete: true,
  pending_types: 0,
  total_value_usd: 0,
  previous_total_value_usd: 0,
  change_percent: 0,
  assets_count: 0,
  item_types: 0,
  missing_prices: 0,
  lis: null,
  lis_stale: false,
  stale_since: null,
  legacy: false,
});

// Without saved results, history knows only an account's Steam value, not how complete it was.
const rowFromHistory = (account: AccountEntry, history: HistoryEntry[]): AccountStats | null => {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const { accounts, ts, approx } = history[index];
    if (Object.hasOwn(accounts, account.id64)) {
      const value = accounts[account.id64];
      const known = { ok: true, legacy: true, scanned_at: ts, total_value_usd: value, assets_count: null };
      return { ...emptyRow(account), ...known, approx_since: approx?.[account.id64] ?? null };
    }
  }
  return null;
};

/** One row per account, holding the last known value from saved results or, failing that, history. */
export const buildRows = (
  accounts: AccountEntry[],
  savedRows: Record<string, AccountStats>,
  history: HistoryEntry[],
): AccountStats[] =>
  accounts.map((account) => {
    const row = savedRows[account.id64] ?? rowFromHistory(account, history) ?? emptyRow(account);
    return {
      ...row,
      nickname: account.nickname,
      steam_name: row.steam_name || account.steam_name || "",
      avatar_url: row.avatar_url || account.avatar_url || "",
    };
  });

export const withProfile = (row: AccountStats, profile: ProfileSummary | undefined): AccountStats => ({
  ...row,
  steam_name: profile?.steamName || row.steam_name,
  avatar_url: profile?.avatarUrl || row.avatar_url,
});

/** Keeps the last known data and records why it could not be refreshed. */
export const failedRow = (previous: AccountStats, error: string): AccountStats => ({
  ...previous,
  ok: false,
  error,
  lis_stale: previous.lis !== null,
});
