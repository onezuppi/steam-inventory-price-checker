import { Backend, createBackend } from "../../electron/backend";

export type { Backend };

export interface TestBackendOptions {
  dir: string;
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export const createTestBackend = ({ dir, ...deps }: TestBackendOptions): Backend =>
  createBackend({
    // Dev-mode layout: accounts.json lives in the app directory, here the same temp directory.
    env: { isPackaged: false, userDataDir: dir, appDir: dir, exePath: dir },
    ...deps,
  });
