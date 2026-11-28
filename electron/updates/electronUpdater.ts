import type { UpdaterPort } from "./controller";

/** Loaded on demand, so a run that is not packaged never touches electron-updater. */
export const loadElectronUpdater = (): UpdaterPort =>
  (require("electron-updater") as typeof import("electron-updater")).autoUpdater as unknown as UpdaterPort;
