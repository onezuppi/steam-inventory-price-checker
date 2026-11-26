// A sandboxed preload cannot load local modules: only type imports are allowed here.
import { contextBridge, ipcRenderer, IpcRendererEvent } from "electron";
import type { ElectronAPI, IpcChannel, IpcInvokeMap, ProgressChannel } from "../shared/ipc";
import type { ProgressFrame } from "../shared/types";

const PROGRESS_CHANNEL: ProgressChannel = "collection-progress";

const invoker =
  <C extends IpcChannel>(channel: C) =>
  (...args: Parameters<IpcInvokeMap[C]>) =>
    ipcRenderer.invoke(channel, ...args) as ReturnType<IpcInvokeMap[C]>;

const api: ElectronAPI = {
  getAccounts: invoker("get-accounts"),
  addAccount: invoker("add-account"),
  updateAccount: invoker("update-account"),
  deleteAccount: invoker("delete-account"),
  startCollection: invoker("start-collection"),
  cancelCollection: invoker("cancel-collection"),
  getStats: invoker("get-stats"),
  getHistory: invoker("get-history"),
  getAccountItems: invoker("get-account-items"),
  getNotices: invoker("get-notices"),
  refreshAccountProfiles: invoker("refresh-account-profiles"),
  onProgress(callback) {
    const listener = (_event: IpcRendererEvent, frame: ProgressFrame) => callback(frame);
    ipcRenderer.on(PROGRESS_CHANNEL, listener);
    return () => void ipcRenderer.removeListener(PROGRESS_CHANNEL, listener);
  },
};

contextBridge.exposeInMainWorld("electronAPI", api);
