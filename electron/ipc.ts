import { BrowserWindow, ipcMain } from "electron";
import type { IpcChannel, IpcInvokeMap, ProgressChannel } from "../shared/ipc";
import type { Backend } from "./backend";

const PROGRESS_CHANNEL: ProgressChannel = "collection-progress";

// Arguments come from the renderer, so they are typed as unknown until checked.
const handle = <C extends IpcChannel>(
  channel: C,
  handler: (first: unknown, second: unknown) => ReturnType<IpcInvokeMap[C]>,
) => ipcMain.handle(channel, (_event, first: unknown, second: unknown) => handler(first, second));

const toIdList = (value: unknown): string[] | undefined => (Array.isArray(value) ? value.map(String) : undefined);

export const registerIpc = (backend: Backend): void => {
  handle("get-accounts", () => backend.getAccounts());
  handle("add-account", (account) => backend.addAccount(account));
  handle("update-account", (id, account) => backend.updateAccount(String(id), account));
  handle("delete-account", (id) => backend.deleteAccount(String(id)));
  handle("cancel-collection", async () => backend.cancelScan());
  handle("get-stats", () => backend.getStats());
  handle("get-history", () => backend.getHistory());
  handle("get-account-items", (id) => backend.getAccountItems(String(id)));
  handle("get-notices", () => backend.getNotices());
  handle("refresh-account-profiles", (ids) => backend.refreshAccountProfiles(toIdList(ids)));
  handle("start-collection", async (ids) => {
    if (backend.isScanning()) {
      throw new Error("A scan is already running");
    }
    // The outcome reaches the renderer as progress frames.
    backend.scan(toIdList(ids)).catch((error) => console.error("collection failed", error));
  });

  backend.onProgress((frame) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(PROGRESS_CHANNEL, frame);
    }
  });
};
