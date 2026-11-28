import type { AccountEntry } from "../shared/types";
import { withoutAccount } from "./domain/results";
import { emptyRow } from "./domain/rows";
import { selectAccounts } from "./domain/selectAccounts";
import type { AccountsStore, ProfileSummary } from "./storage/accountsStore";
import type { ResultsStore } from "./storage/resultsStore";

interface AccountOperationDeps {
  accounts: AccountsStore;
  results: ResultsStore;
  fetchProfile(id64: string): Promise<ProfileSummary>;
}

/**
 * Changes to the account list. Saved results belong to a SteamID64 and are removed with it.
 * History is a record of past scans and is never rewritten.
 */
export const createAccountOperations = ({ accounts, results, fetchProfile }: AccountOperationDeps) => {
  const forget = (id64: string) => results.update((saved) => withoutAccount(saved, id64));

  /**
   * An empty saved row marks an account as new. Without one it would take over the value that
   * history still holds from before it was removed. History stands in only for old app data.
   */
  const startEmpty = (account: AccountEntry) =>
    results.update((saved) => ({ ...saved, rows: { ...saved.rows, [account.id64]: emptyRow(account) } }));

  return {
    async addAccount(input: unknown): Promise<AccountEntry[]> {
      const updated = await accounts.add(input);
      await startEmpty(updated[updated.length - 1]);
      return updated;
    },
    async updateAccount(id64: string, input: unknown): Promise<AccountEntry[]> {
      const previousIds = new Set((await accounts.list()).map((account) => account.id64));
      const updated = await accounts.update(id64, input);
      if (!updated.some((account) => account.id64 === id64)) {
        await forget(id64);
        await Promise.all(updated.filter((account) => !previousIds.has(account.id64)).map(startEmpty));
      }
      return updated;
    },
    async deleteAccount(id64: string): Promise<AccountEntry[]> {
      const remaining = await accounts.remove(id64);
      await forget(id64);
      return remaining;
    },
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
