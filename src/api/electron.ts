import type { AccountEntry, AccountStats, HistoryEntry, ItemRow, ProgressFrame, SummaryPayload } from "../types/models";

export type { AccountEntry, AccountStats, HistoryEntry, ItemRow, ProgressFrame, SummaryPayload };

const electronAPI = window.electronAPI;

export const getAccounts = async (): Promise<AccountEntry[]> => {
  return electronAPI.getAccounts();
};

export const saveAccounts = async (accounts: AccountEntry[]): Promise<AccountEntry[]> => {
  return electronAPI.saveAccounts(accounts);
};

export const startCollection = async (targetIds?: string[]): Promise<void> => {
  return electronAPI.startCollection(targetIds);
};

export const getStats = async (): Promise<{ rows: AccountStats[]; summary: SummaryPayload }> => {
  return electronAPI.getStats();
};

export const getHistory = async (): Promise<HistoryEntry[]> => {
  return electronAPI.getHistory();
};

export const getAccountItems = async (id: string): Promise<ItemRow[]> => {
  return electronAPI.getAccountItems(id);
};

export const refreshAccountProfiles = async (ids?: string[]): Promise<AccountEntry[]> => {
  return electronAPI.refreshAccountProfiles(ids);
};

export const onProgress = (callback: (frame: ProgressFrame) => void): (() => void) => {
  return electronAPI.onProgress(callback);
};
