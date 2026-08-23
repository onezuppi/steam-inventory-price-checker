import type { AccountEntry, AccountStats, ItemRow, ProgressFrame, SummaryPayload } from "./models";

export interface ElectronAPI {
  getAccounts(): Promise<AccountEntry[]>;
  saveAccounts(accounts: AccountEntry[]): Promise<AccountEntry[]>;
  startCollection(targetIds?: string[]): Promise<void>;
  getStats(): Promise<{ rows: AccountStats[]; summary: SummaryPayload }>;
  getAccountItems(id: string): Promise<ItemRow[]>;
  refreshAccountProfiles(ids?: string[]): Promise<AccountEntry[]>;
  onProgress(callback: (frame: ProgressFrame) => void): () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
