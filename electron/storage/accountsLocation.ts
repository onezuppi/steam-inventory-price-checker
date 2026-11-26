import { promises as fs } from "node:fs";
import path from "node:path";
import { writeFileAtomic } from "./atomicWrite";
import { isMissingFileError } from "./jsonFile";

const ACCOUNTS_FILENAME = "accounts.json";

export interface AppEnv {
  isPackaged: boolean;
  userDataDir: string;
  /** The project root in development. */
  appDir: string;
  exePath: string;
}

const exists = async (file: string): Promise<boolean> => {
  try {
    await fs.stat(file);
    return true;
  } catch (error) {
    if (isMissingFileError(error)) {
      return false;
    }
    throw error;
  }
};

// The install folder is often read-only, so installed apps use the per-user data directory.
export const accountsPath = (env: AppEnv): string =>
  path.join(env.isPackaged ? env.userDataDir : env.appDir, ACCOUNTS_FILENAME);

/** Creates the accounts file on first run. An existing file is never touched. */
export const ensureAccountsFile = async (env: AppEnv): Promise<string> => {
  const target = accountsPath(env);
  if (await exists(target)) {
    return target;
  }
  // Old packaged builds kept accounts.json next to the executable.
  const legacy = env.isPackaged ? path.join(path.dirname(env.exePath), ACCOUNTS_FILENAME) : null;
  const content = legacy && (await exists(legacy)) ? await fs.readFile(legacy) : "[]";
  await writeFileAtomic(target, content);
  return target;
};
