import { BrowserWindow, ipcMain } from "electron";
import type { IpcChannel, IpcInvokeMap, ProgressChannel } from "../shared/ipc";
import type { Backend } from "./backend";
import { parseTargets } from "./domain/selectAccounts";
import type { Updates } from "./updates/controller";

const PROGRESS_CHANNEL: ProgressChannel = "collection-progress";

// Arguments come from the renderer, so they are typed as unknown until checked.
const handle = <C extends IpcChannel>(
  channel: C,
  handler: (first: unknown, second: unknown) => ReturnType<IpcInvokeMap[C]>,
) => ipcMain.handle(channel, (_event, first: unknown, second: unknown) => handler(first, second));

export const broadcast = (channel: string, payload: unknown): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(channel, payload);
  }
};

export const registerIpc = (backend: Backend, updates: Updates): void => {
  handle("get-accounts", () => backend.getAccounts());
  handle("add-account", (account) => backend.addAccount(account));
  handle("update-account", (id, account) => backend.updateAccount(String(id), account));
  handle("delete-account", (id) => backend.deleteAccount(String(id)));
  handle("cancel-collection", async () => backend.cancelScan());
  handle("get-snapshot", () => backend.getSnapshot());
  handle("get-history", () => backend.getHistory());
  handle("get-notices", () => backend.getNotices());
  handle("refresh-account-profiles", (ids) => backend.refreshAccountProfiles(parseTargets(ids)));
  handle("get-update-state", async () => updates.state());
  handle("download-update", async () => updates.download());
  handle("install-update", async () => updates.install());
  handle("start-collection", async (ids) => {
    // The app is about to restart.
    if (updates.isInstalling()) {
      throw new Error("An update is being installed");
    }
    if (backend.isScanning()) {
      throw new Error("A scan is already running");
    }
    // The outcome reaches the renderer as progress frames.
    backend.scan(parseTargets(ids)).catch((error) => console.error("collection failed", error));
  });

  backend.onProgress((frame) => broadcast(PROGRESS_CHANNEL, frame));
};
