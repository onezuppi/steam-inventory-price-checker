import { app, BrowserWindow, net } from "electron";
import { abortableSleep } from "./abort";
import { createBackend } from "./backend";
import { registerIpc } from "./ipc";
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

const start = () => {
  registerIpc(
    createBackend({
      env: {
        isPackaged: app.isPackaged,
        userDataDir: app.getPath("userData"),
        appDir: app.getAppPath(),
        exePath: app.getPath("exe"),
      },
      fetch: createExternalFetch((url, init) => net.fetch(url, init)),
      sleep: abortableSleep,
      now: () => Date.now(),
    }),
  );

  void app.whenReady().then(() => {
    createWindow();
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
