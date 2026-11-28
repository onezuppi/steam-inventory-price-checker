import { invalidSteamId64Message, isValidSteamId64 } from "./steamId";
import type { AccountEntry, AccountInput } from "./types";

/**
 * The rules for adding (`originalId` omitted) or editing an account, shared by form and storage.
 * Expects trimmed values. An unchanged ID is never re-judged: older versions accepted any string.
 */
export const accountProblem = (input: AccountInput, accounts: AccountEntry[], originalId?: string): string | null => {
  if (!input.nickname || !input.id64) {
    return "Fill nickname and SteamID64";
  }
  if (input.id64 === originalId) {
    return null;
  }
  if (!isValidSteamId64(input.id64)) {
    return invalidSteamId64Message(input.id64);
  }
  return accounts.some((account) => account.id64 === input.id64) ? "This SteamID64 is already added" : null;
};
