import type { AccountStats } from "../../shared/types";
import type { ScanResults } from "../domain/results";
import { selectAccounts } from "../domain/selectAccounts";
import { commitScan, CommitDeps, refreshScannedProfiles, UnsavedScanError } from "./commitScan";
import { errorMessage } from "./fetchAccounts";
import { mergeResults } from "./mergeResults";
import { createProgressReporter } from "./progress";
import { runScan, ScanDeps } from "./runScan";
import { createSession, ScanSession } from "./session";

export type CollectorDeps = ScanDeps & CommitDeps;

interface ActiveScan {
  controller: AbortController;
  relisted: Set<string>;
  /** Present until its results are saved. */
  session: ScanSession | null;
}

export const createCollector = (deps: CollectorDeps) => {
  const progress = createProgressReporter();
  let active: ActiveScan | null = null;

  const commit = async (scan: ActiveScan, mode: "final" | "cancelled") => {
    if (scan.session) {
      await commitScan(scan.session, mode, deps, progress);
      scan.session = null;
    }
  };

  const run = async (scan: ActiveScan, targetIds?: string[]) => {
    const { signal } = scan.controller;
    const targets = selectAccounts(await deps.accounts.list(), targetIds);
    if (!targets.length) {
      throw new Error("no accounts selected for collection");
    }
    const saved = await deps.results.load();
    const session = createSession(targets, new Date(deps.now()).toISOString(), scan.relisted);
    scan.session = session;
    await runScan(session, saved, { deps, progress, signal });
    await commit(scan, "final");
    await refreshScannedProfiles(session, deps, progress, signal);
  };

  const reportUnsaved = (error: unknown) => {
    const message = errorMessage(error);
    progress.addError(message);
    progress.publish({ stage: "unsaved", message });
  };

  // `active` is cleared before the last frame: the UI may start the next scan when it sees it.
  const execute = async (scan: ActiveScan, targetIds?: string[]) => {
    try {
      await run(scan, targetIds);
    } catch (error) {
      if (error instanceof UnsavedScanError) {
        active = null;
        reportUnsaved(error);
        return;
      }
      if (!scan.controller.signal.aborted) {
        active = null;
        progress.fail(errorMessage(error));
        throw error;
      }
    }
    if (scan.controller.signal.aborted) {
      // A cancel after the last price leaves nothing unfinished.
      try {
        await commit(scan, scan.session?.pricingDone ? "final" : "cancelled");
      } catch (error) {
        active = null;
        reportUnsaved(error);
        return;
      }
      active = null;
      progress.publish({ stage: "cancelled", message: "Scan cancelled" });
      return;
    }
    active = null;
    progress.publish({ stage: "finished", message: "Collection complete" });
  };

  return {
    isRunning: () => active !== null,
    onProgress: progress.subscribe,
    cancel: () => active?.controller.abort(),
    /** A running scan must not write what it read for this ID before it was listed anew. */
    relist: (id64: string) => void active?.relisted.add(id64),
    async start(targetIds?: string[]): Promise<void> {
      if (active) {
        throw new Error("A scan is already running");
      }
      active = { controller: new AbortController(), relisted: new Set(), session: null };
      progress.reset();
      await execute(active, targetIds);
    },
    /** What the results look like right now, including a running scan. Nothing is saved. */
    preview(saved: ScanResults, rows: AccountStats[]) {
      return active?.session ? mergeResults(saved, rows, active.session, "provisional") : { rows, results: saved };
    },
  };
};
