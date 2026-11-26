import type { AccountEntry, AccountInput, HistoryEntry, ItemRow, ProgressFrame, StatsPayload } from "./types";

/** Request/response channels: channel name -> handler signature. */
export interface IpcInvokeMap {
  "get-accounts": () => Promise<AccountEntry[]>;
  "add-account": (account: AccountInput) => Promise<AccountEntry[]>;
  "update-account": (id64: string, account: AccountInput) => Promise<AccountEntry[]>;
  "delete-account": (id64: string) => Promise<AccountEntry[]>;
  "start-collection": (targetIds?: string[]) => Promise<void>;
  "cancel-collection": () => Promise<void>;
  "get-stats": () => Promise<StatsPayload>;
  "get-history": () => Promise<HistoryEntry[]>;
  "get-account-items": (accountId: string) => Promise<ItemRow[]>;
  "get-notices": () => Promise<string[]>;
  /** Resolves to true when some profile changed. */
  "refresh-account-profiles": (ids?: string[]) => Promise<boolean>;
}

export type IpcChannel = keyof IpcInvokeMap;

export type ProgressChannel = "collection-progress";

/** The surface the preload script exposes as `window.electronAPI`. */
export interface ElectronAPI {
  getAccounts: IpcInvokeMap["get-accounts"];
  addAccount: IpcInvokeMap["add-account"];
  updateAccount: IpcInvokeMap["update-account"];
  deleteAccount: IpcInvokeMap["delete-account"];
  startCollection: IpcInvokeMap["start-collection"];
  cancelCollection: IpcInvokeMap["cancel-collection"];
  getStats: IpcInvokeMap["get-stats"];
  getHistory: IpcInvokeMap["get-history"];
  getAccountItems: IpcInvokeMap["get-account-items"];
  getNotices: IpcInvokeMap["get-notices"];
  refreshAccountProfiles: IpcInvokeMap["refresh-account-profiles"];
  onProgress(callback: (frame: ProgressFrame) => void): () => void;
}
