import { randomUUID } from "node:crypto";
import type { HistoryEntry } from "../../shared/types";
import type { ScanResults } from "../domain/results";
import { buildRows, withProfile } from "../domain/rows";
import { buildHistoryEntry, buildSummary } from "../domain/totals";
import type { ScanMode } from "../domain/valueAccount";
import type { AccountsStore, ProfileSummary } from "../storage/accountsStore";
import { HistoryStore, samePoint } from "../storage/historyStore";
import type { ResultsStore } from "../storage/resultsStore";
import { errorMessage, SteamAccountSource } from "./fetchAccounts";
import { mergeResults } from "./mergeResults";
import type { ProgressReporter } from "./progress";
import type { ScanSession } from "./session";

export interface CommitDeps {
  accounts: AccountsStore;
  results: ResultsStore;
  history: HistoryStore;
}

const attempt = async (label: string, progress: ProgressReporter, task: () => Promise<unknown>) => {
  try {
    await task();
  } catch (error) {
    progress.addError(`${label}: ${errorMessage(error)}`);
  }
};

/** The results could not be written: the scan is not saved and nothing from it is recorded. */
export class UnsavedScanError extends Error {
  constructor(reason: string) {
    super(`The scan was not saved: ${reason}. The previously saved values are still shown`);
  }
}

const unseen = (points: HistoryEntry[], history: HistoryEntry[]) =>
  points.filter((point) => !history.some((entry) => samePoint(entry, point)));

/**
 * Saves what the scan learned onto whatever is saved now, for the accounts that exist now.
 * The history point is saved in the same write as the results and only then copied to the
 * history file, so the two cannot disagree for good: a missed copy is repeated later.
 */
export const commitScan = async (
  session: ScanSession,
  mode: Exclude<ScanMode, "provisional">,
  deps: CommitDeps,
  progress: ProgressReporter,
): Promise<void> => {
  // An unreadable history must not cost the scan: the point waits in the results. The write
  // below reads it again and reports the problem.
  const history = await deps.history.getAll().catch(() => []);
  let saved: ScanResults;
  try {
    saved = await deps.results.update(async (latest) => {
      const rows = buildRows(await deps.accounts.list(), latest.rows, history);
      const merged = mergeResults(latest, rows, session, mode);
      const { totalItems } = buildSummary(merged.rows, session.scannedAt, history);
      const entry = buildHistoryEntry(merged.rows, totalItems, session.scannedAt, merged.recorded, session.reading);
      const added = entry ? [{ ...entry, id: randomUUID() }] : [];
      return { ...merged.results, unrecorded: [...unseen(latest.unrecorded, history), ...added] };
    });
  } catch (error) {
    throw new UnsavedScanError(errorMessage(error));
  }
  await attempt("history (the point is saved and will be added later)", progress, () =>
    deps.history.appendMissing(saved.unrecorded),
  );
};

/** Names and avatars are cosmetic, so they are fetched after the results are safe. */
export const refreshScannedProfiles = async (
  session: ScanSession,
  deps: CommitDeps & { steam: SteamAccountSource },
  progress: ProgressReporter,
  signal: AbortSignal,
): Promise<void> => {
  progress.publish({ message: "Updating profiles" });
  const profiles: Record<string, ProfileSummary> = {};
  for (const { id64 } of session.targets) {
    profiles[id64] = await deps.steam.fetchProfile(id64, signal);
  }
  await attempt("saving profiles", progress, () =>
    deps.results.update((latest) => ({
      ...latest,
      rows: Object.fromEntries(
        Object.entries(latest.rows).map(([id64, row]) => [id64, withProfile(row, profiles[id64])]),
      ),
    })),
  );
};
