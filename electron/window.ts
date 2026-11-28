import path from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow } from "electron";
import { lockDownNavigation } from "./security";

const DEV_SERVER_URL = "http://localhost:5173";

export const createWindow = (): BrowserWindow => {
  const window = new BrowserWindow({
    width: 1200,
    height: 820,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.once("ready-to-show", () => window.show());

  // __dirname is dist-electron/electron; the renderer build is in dist.
  const indexFile = path.join(__dirname, "../../dist/index.html");
  const appUrl = app.isPackaged ? pathToFileURL(indexFile).toString() : DEV_SERVER_URL;
  lockDownNavigation(window.webContents, appUrl);

  if (app.isPackaged) {
    void window.loadFile(indexFile);
  } else {
    void window.loadURL(DEV_SERVER_URL);
    window.webContents.openDevTools({ mode: "detach" });
  }
  return window;
};
