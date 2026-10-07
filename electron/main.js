const path = require("path");
const { app, BrowserWindow, ipcMain } = require("electron");
const accountsService = require("./services/accounts");
const collector = require("./collector");

const isDevelopment = process.env.NODE_ENV !== "production";

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDevelopment) {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.once("ready-to-show", () => mainWindow.show());
}

app.on("ready", () => {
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

collector.onProgress((frame) => {
  BrowserWindow.getAllWindows().forEach((window) => {
    window.webContents.send("collection-progress", frame);
  });
});

ipcMain.handle("get-accounts", () => accountsService.getAccounts());

ipcMain.handle("save-accounts", (_, payload) => accountsService.saveAccounts(payload));

ipcMain.handle("start-collection", async (_, targetIds) => {
  if (collector.isRunning()) {
    throw new Error("collection already running");
  }
  collector.startCollection(targetIds).catch((error) => {
    console.error("collection failed", error);
  });
});

ipcMain.handle("get-stats", () => collector.getStats());
ipcMain.handle("get-history", () => collector.getHistory());

ipcMain.handle("get-account-items", (_, accountId) => collector.getAccountItems(accountId));
ipcMain.handle("refresh-account-profiles", (_, ids) => collector.refreshAccountProfiles(ids));
