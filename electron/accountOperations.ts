import type { AccountEntry } from "../shared/types";
import { withoutAccount } from "./domain/results";
import { emptyRow } from "./domain/rows";
import { selectAccounts } from "./domain/selectAccounts";
import type { AccountsStore, ProfileSummary } from "./storage/accountsStore";
import type { Notices } from "./storage/notices";
import type { ResultsStore } from "./storage/resultsStore";
import { createSerialQueue } from "./storage/serialQueue";

interface AccountOperationDeps {
  accounts: AccountsStore;
  results: ResultsStore;
  notices: Notices;
  fetchProfile(id64: string): Promise<ProfileSummary>;
  /** Told before an ID is listed, so a running scan can drop what it holds for it. */
  onListing(id64: string): void;
}

/**
 * Changes to the account list. Saved results belong to a SteamID64 and are removed with it.
 * History is a record of past scans and is never rewritten.
 *
 * An operation throws only while the account list is still unchanged, so its outcome always
 * matches what was written.
 */
export const createAccountOperations = ({ accounts, results, notices, fetchProfile, onListing }: AccountOperationDeps) => {
  const oneAtATime = createSerialQueue();

  /** Old results that stay behind are never shown: listing the ID again clears them first. */
  const forget = (id64: string) =>
    results
      .update((saved) => withoutAccount(saved, id64))
      .catch(() => {
        notices.add(
          "The account list was changed, but the saved results of the removed account could not be cleared. " +
            "They are not shown, and they are cleared if its SteamID64 is added again.",
        );
      });

  /**
   * Done before an ID is listed, so nothing saved earlier under it can come back. The empty row
   * also marks it as new: without one it would take over the value history still holds.
   */
  const startEmpty = (account: AccountEntry) => {
    onListing(account.id64);
    return results.update((saved) => {
      const cleared = withoutAccount(saved, account.id64);
      return { ...cleared, rows: { ...cleared.rows, [account.id64]: emptyRow(account) } };
    });
  };

  return {
    addAccount: (input: unknown): Promise<AccountEntry[]> =>
      oneAtATime(async () => {
        await startEmpty(await accounts.check(input));
        return accounts.add(input);
      }),
    updateAccount: (id64: string, input: unknown): Promise<AccountEntry[]> =>
      oneAtATime(async () => {
        const edited = await accounts.check(input, id64);
        if (edited.id64 === id64) {
          return accounts.update(id64, input);
        }
        await startEmpty(edited);
        const updated = await accounts.update(id64, input);
        await forget(id64);
        return updated;
      }),
    deleteAccount: (id64: string): Promise<AccountEntry[]> =>
      oneAtATime(async () => {
        const remaining = await accounts.remove(id64);
        await forget(id64);
        return remaining;
      }),
    /**
     * Returns whether anything changed, never a list: one read before these slow requests
     * would be stale by now, and showing it would hide accounts added meanwhile.
     */
    async refreshAccountProfiles(targetIds?: string[]): Promise<boolean> {
      const profiles: Record<string, ProfileSummary> = {};
      for (const { id64 } of selectAccounts(await accounts.list(), targetIds)) {
        const profile = await fetchProfile(id64);
        if (profile.avatarUrl || profile.steamName) {
          profiles[id64] = profile;
        }
      }
      const changed = Object.keys(profiles).length > 0;
      if (changed) {
        await accounts.updateProfiles(profiles);
      }
      return changed;
    },
  };
};
