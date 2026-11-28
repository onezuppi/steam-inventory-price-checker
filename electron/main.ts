import { app, BrowserWindow, net } from "electron";
import { abortableSleep } from "./abort";
import { createBackend } from "./backend";
import type { UpdateChannel } from "../shared/ipc";
import { broadcast, registerIpc } from "./ipc";
import { createUpdates } from "./updates/controller";
import { loadElectronUpdater } from "./updates/electronUpdater";
import { createWindow } from "./window";
import { createExternalFetch } from "./externalFetch";

const focusExistingWindow = () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window) {
    if (window.isMinimized()) {
      window.restore();
    }
    window.focus();
  }
};

const UPDATE_CHANNEL: UpdateChannel = "update-state";

const start = () => {
  const backend = createBackend({
    env: {
      isPackaged: app.isPackaged,
      userDataDir: app.getPath("userData"),
      appDir: app.getAppPath(),
      exePath: app.getPath("exe"),
    },
    fetch: createExternalFetch((url, init) => net.fetch(url, init)),
    sleep: abortableSleep,
    now: () => Date.now(),
  });
  const updates = createUpdates({
    load: app.isPackaged ? loadElectronUpdater : null,
    isScanning: backend.isScanning,
    log: (message) => console.warn(message),
    onState: (state) => broadcast(UPDATE_CHANNEL, state),
  });
  registerIpc(backend, updates);

  void app.whenReady().then(() => {
    createWindow();
    // Once per start. It downloads and installs nothing.
    void updates.check();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
};

// Two instances would overwrite each other's data files.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", focusExistingWindow);
  start();
} else {
  app.quit();
}
