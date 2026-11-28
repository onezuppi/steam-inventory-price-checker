import type { UpdateState } from "../../shared/types";

/** The part of electron-updater's `autoUpdater` the app uses. */
export interface UpdaterPort {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowPrerelease: boolean;
  allowDowngrade: boolean;
  disableWebInstaller: boolean;
  // The payload differs by event, so each listener names the one it expects.
  on(event: string, listener: (...args: any[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
}

export interface UpdatesDeps {
  /** null when the app is not packaged: such a run has no updates. */
  load: (() => UpdaterPort) | null;
  isScanning(): boolean;
  log(message: string): void;
  onState(state: UpdateState): void;
}

interface VersionInfo {
  version: string;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Nothing is downloaded or installed unless the user asks, and nothing is installed during a scan. */
export const createUpdates = ({ load, isScanning, log, onState }: UpdatesDeps) => {
  let port: UpdaterPort | null = null;
  let state: UpdateState = { status: "none" };
  let installing = false;

  const set = (next: UpdateState) => {
    state = next;
    onState(next);
  };

  // A failed check changes nothing. A failed download or install is shown next to its button.
  const failed = (error: unknown) => {
    log(`update: ${messageOf(error)}`);
    if (state.status === "downloading") {
      set({ status: "available", version: state.version, failed: true });
    } else if (installing && state.status === "ready") {
      installing = false;
      set({ ...state, failed: true });
    }
  };

  const attach = (updater: UpdaterPort) => {
    updater.autoDownload = false;
    // The default would install on the next quit without asking.
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    // The release holds the whole installer.
    updater.disableWebInstaller = true;
    updater.on("error", failed);
    updater.on("update-available", ({ version }: VersionInfo) => {
      if (state.status === "none") {
        set({ status: "available", version });
      }
    });
    updater.on("update-downloaded", ({ version }: VersionInfo) => set({ status: "ready", version }));
  };

  return {
    state: () => state,
    isInstalling: () => installing,
    async check(): Promise<void> {
      if (!load || port) {
        return;
      }
      try {
        port = load();
        attach(port);
        await port.checkForUpdates();
      } catch (error) {
        failed(error);
      }
    },
    download(): void {
      if (!port || state.status !== "available") {
        throw new Error("There is no update to download");
      }
      set({ status: "downloading", version: state.version });
      port.downloadUpdate().catch(failed);
    },
    install(): void {
      if (!port || state.status !== "ready") {
        throw new Error("The update is not ready to be installed");
      }
      if (isScanning()) {
        throw new Error("Wait for the scan to finish, or cancel it, before installing the update");
      }
      installing = true;
      try {
        port.quitAndInstall(false, true);
      } catch (error) {
        failed(error);
      }
    },
  };
};

export type Updates = ReturnType<typeof createUpdates>;
