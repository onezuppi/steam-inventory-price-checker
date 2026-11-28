import type { AccountEntry, AccountInput, HistoryEntry, ProgressFrame, Snapshot, UpdateState } from "./types";

/** Request/response channels: channel name -> handler signature. */
export interface IpcInvokeMap {
  "get-accounts": () => Promise<AccountEntry[]>;
  "add-account": (account: AccountInput) => Promise<AccountEntry[]>;
  "update-account": (id64: string, account: AccountInput) => Promise<AccountEntry[]>;
  "delete-account": (id64: string) => Promise<AccountEntry[]>;
  "start-collection": (targetIds?: string[]) => Promise<void>;
  "cancel-collection": () => Promise<void>;
  "get-snapshot": () => Promise<Snapshot>;
  "get-history": () => Promise<HistoryEntry[]>;
  "get-notices": () => Promise<string[]>;
  /** Resolves to true when some profile changed. */
  "refresh-account-profiles": (ids?: string[]) => Promise<boolean>;
  "get-update-state": () => Promise<UpdateState>;
  "download-update": () => Promise<void>;
  "install-update": () => Promise<void>;
}

export type IpcChannel = keyof IpcInvokeMap;

export type ProgressChannel = "collection-progress";
export type UpdateChannel = "update-state";

/** The surface the preload script exposes as `window.electronAPI`. */
export interface ElectronAPI {
  getAccounts: IpcInvokeMap["get-accounts"];
  addAccount: IpcInvokeMap["add-account"];
  updateAccount: IpcInvokeMap["update-account"];
  deleteAccount: IpcInvokeMap["delete-account"];
  startCollection: IpcInvokeMap["start-collection"];
  cancelCollection: IpcInvokeMap["cancel-collection"];
  getSnapshot: IpcInvokeMap["get-snapshot"];
  getHistory: IpcInvokeMap["get-history"];
  getNotices: IpcInvokeMap["get-notices"];
  refreshAccountProfiles: IpcInvokeMap["refresh-account-profiles"];
  getUpdateState: IpcInvokeMap["get-update-state"];
  downloadUpdate: IpcInvokeMap["download-update"];
  installUpdate: IpcInvokeMap["install-update"];
  onProgress(callback: (frame: ProgressFrame) => void): () => void;
  onUpdateState(callback: (state: UpdateState) => void): () => void;
}
