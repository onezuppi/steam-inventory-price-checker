import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const created: string[] = [];

process.on("exit", () => {
  for (const dir of created) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A fresh directory that is removed when the test process ends. */
export const createTempDir = async (): Promise<string> => {
  const dir = mkdtempSync(path.join(tmpdir(), "sipc-test-"));
  created.push(dir);
  return dir;
};
