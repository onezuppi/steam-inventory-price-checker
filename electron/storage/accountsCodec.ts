import type { AccountEntry } from "../../shared/types";
import { Decoded, isRecord } from "./decode";

export type StoredAccount = Required<AccountEntry>;

const text = (value: unknown): string => String(value ?? "").trim();

export const normalizeAccount = (raw: Record<string, unknown>): StoredAccount => ({
  nickname: text(raw.nickname),
  id64: text(raw.id64),
  steam_name: text(raw.steam_name),
  avatar_url: text(raw.avatar_url),
});

/**
 * Stored accounts are never judged by SteamID64 format: older versions accepted any string.
 * An entry without an ID is unusable, and a repeated ID counts once (the first wins).
 */
export const decodeAccounts = (raw: unknown): Decoded<StoredAccount[]> => {
  if (!Array.isArray(raw)) {
    throw new Error("expected a list of accounts");
  }
  const accounts = new Map<string, StoredAccount>();
  const repeated: string[] = [];
  let unusable = 0;
  const numeric: string[] = [];
  for (const entry of raw) {
    const account = isRecord(entry) ? normalizeAccount(entry) : null;
    if (isRecord(entry) && typeof entry.id64 === "number") {
      // JSON numbers cannot hold 17 digits: what was read may be another person's ID.
      numeric.push(account?.nickname || "unnamed");
    } else if (!account?.id64) {
      unusable += 1;
    } else if (accounts.has(account.id64)) {
      repeated.push(account.nickname || account.id64);
    } else {
      accounts.set(account.id64, { ...account, nickname: account.nickname || account.id64 });
    }
  }
  const blocked = numeric.length
    ? `the SteamID64 of ${numeric.join(", ")} is written as a number, which loses digits. Put it in quotes ` +
      "in the file. Until then it is not used and accounts cannot be changed in the app"
    : undefined;
  const problems = [
    blocked ?? "",
    unusable ? `${unusable} entries without a SteamID64 are not shown` : "",
    repeated.length
      ? `the same SteamID64 is listed more than once and is counted once (ignored: ${repeated.join(", ")})`
      : "",
  ].filter(Boolean);
  const problem = problems.join("; ") || undefined;
  return { value: [...accounts.values()], lossy: problems.length > 0, problem, blocked: blocked && `accounts.json: ${blocked}` };
};
