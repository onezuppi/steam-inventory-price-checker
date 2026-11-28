import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { writeFileAtomic } from "./atomicWrite";
import type { Decoded } from "./decode";

export type JsonReadResult<T> =
  | { status: "missing" }
  | {
      status: "ok";
      value: T;
      backupPath: string | null;
      problem?: string;
      blocked?: string;
      /** Set the one time a copy from before the upgrade is made. */
      upgradeBackupPath: string | null;
    }
  | { status: "corrupt"; backupPath: string; reason: string };

export const isMissingFileError = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

const BYTE_ORDER_MARK = /^\uFEFF/;

// The name depends on the content, so reading the same file twice makes one backup, and other
// content gets another. Backups are written atomically: one that exists is complete.
const backupName = (file: string, kind: string, content: Buffer) =>
  `${file}.${kind}-${createHash("sha1").update(content).digest("hex").slice(0, 8)}.bak`;

const backUp = async (file: string, content: Buffer): Promise<string> => {
  const backupPath = backupName(file, "corrupt", content);
  await writeOnce(backupPath, content);
  return backupPath;
};

/** Resolves to whether the file was written now. */
const writeOnce = async (file: string, content: Buffer): Promise<boolean> => {
  const exists = await fs.access(file).then(
    () => true,
    () => false,
  );
  if (!exists) {
    await writeFileAtomic(file, content);
  }
  return !exists;
};

/**
 * Anything not read in full is backed up before the caller gets a chance to overwrite it.
 * Errors other than "no such file" (and a failed backup) are thrown: the content is
 * unknown or unprotected, so the caller must not treat the file as empty.
 */
export const readJsonFile = async <T>(
  file: string,
  decode: (raw: unknown) => Decoded<T>,
): Promise<JsonReadResult<T>> => {
  let content: Buffer;
  try {
    content = await fs.readFile(file);
  } catch (error) {
    if (isMissingFileError(error)) {
      return { status: "missing" };
    }
    throw error;
  }

  let decoded: Decoded<T>;
  try {
    // Windows editors may add a byte order mark, which is not damage.
    decoded = decode(JSON.parse(content.toString("utf-8").replace(BYTE_ORDER_MARK, "")));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { status: "corrupt", backupPath: await backUp(file, content), reason };
  }
  const backupPath = decoded.lossy ? await backUp(file, content) : null;
  const upgradeCopy = backupName(file, "before-upgrade", content);
  const upgradeBackupPath = decoded.upgrade && (await writeOnce(upgradeCopy, content)) ? upgradeCopy : null;
  const { value, problem, blocked } = decoded;
  return { status: "ok", value, backupPath, problem, blocked, upgradeBackupPath };
};
