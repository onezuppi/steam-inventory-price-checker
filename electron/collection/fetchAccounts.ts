import { throwIfCancelled } from "../abort";
import type { InventorySnapshot } from "../domain/results";
import type { RequestContext } from "../steam/httpClient";
import type { ProfileSummary } from "../storage/accountsStore";
import type { ProgressReporter } from "./progress";
import type { ScanSession } from "./session";

export interface SteamAccountSource {
  fetchInventory(steamId: string, context: RequestContext): Promise<InventorySnapshot>;
  fetchProfile(steamId: string, signal?: AbortSignal): Promise<ProfileSummary>;
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const fetchAccounts = async (
  session: ScanSession,
  source: SteamAccountSource,
  progress: ProgressReporter,
  request: RequestContext,
  onSnapshot: (snapshot: InventorySnapshot) => Promise<void>,
): Promise<void> => {
  for (const [index, account] of session.targets.entries()) {
    throwIfCancelled(request.signal);
    session.reading = account.id64;
    try {
      const snapshot = await source.fetchInventory(account.id64, request);
      session.fetched.set(account.id64, { snapshot, error: null });
      session.reading = null;
      await onSnapshot(snapshot);
    } catch (failure) {
      throwIfCancelled(request.signal);
      const error = errorMessage(failure);
      session.fetched.set(account.id64, { snapshot: null, error });
      session.reading = null;
      progress.addError(`${account.nickname}: ${error}`);
    }
    progress.publish({ completedAccounts: index + 1, message: `Loaded ${account.nickname}` });
  }
};
