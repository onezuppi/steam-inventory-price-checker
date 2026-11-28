// A sandboxed preload cannot load local modules: only type imports are allowed here.
import { contextBridge, ipcRenderer, IpcRendererEvent } from "electron";
import type { ElectronAPI, IpcChannel, IpcInvokeMap, ProgressChannel, UpdateChannel } from "../shared/ipc";
import type { ProgressFrame, UpdateState } from "../shared/types";

const PROGRESS_CHANNEL: ProgressChannel = "collection-progress";
const UPDATE_CHANNEL: UpdateChannel = "update-state";

const subscribe =
  <T>(channel: string) =>
  (callback: (payload: T) => void) => {
    const listener = (_event: IpcRendererEvent, payload: T) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => void ipcRenderer.removeListener(channel, listener);
  };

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
  getSnapshot: invoker("get-snapshot"),
  getHistory: invoker("get-history"),
  getNotices: invoker("get-notices"),
  refreshAccountProfiles: invoker("refresh-account-profiles"),
  getUpdateState: invoker("get-update-state"),
  downloadUpdate: invoker("download-update"),
  installUpdate: invoker("install-update"),
  onProgress: subscribe<ProgressFrame>(PROGRESS_CHANNEL),
  onUpdateState: subscribe<UpdateState>(UPDATE_CHANNEL),
};

contextBridge.exposeInMainWorld("electronAPI", api);
