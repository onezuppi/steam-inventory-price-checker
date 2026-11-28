import { accountProblem } from "../../shared/accountRules";
import { decodeAccounts, normalizeAccount, StoredAccount } from "./accountsCodec";
import { AppEnv, ensureAccountsFile } from "./accountsLocation";
import { writeFileAtomic } from "./atomicWrite";
import { isRecord } from "./decode";
import { readJsonFile } from "./jsonFile";
import type { Notices } from "./notices";
import { createSerialQueue } from "./serialQueue";

export interface ProfileSummary {
  steamName: string;
  avatarUrl: string;
}

const validated = (input: unknown, accounts: StoredAccount[], originalId?: string): StoredAccount => {
  // A number has already lost digits before it gets here.
  if (isRecord(input) && typeof input.id64 !== "string") {
    throw new Error("The SteamID64 must be sent as text, in quotes");
  }
  const account = normalizeAccount(isRecord(input) ? input : {});
  const problem = accountProblem(account, accounts, originalId);
  if (problem) {
    throw new Error(problem);
  }
  return account;
};

const indexOfAccount = (accounts: StoredAccount[], id64: string): number => {
  const index = accounts.findIndex((account) => account.id64 === id64);
  if (index < 0) {
    throw new Error("This account no longer exists");
  }
  return index;
};

export const createAccountsStore = (env: AppEnv, notices: Notices) => {
  const queue = createSerialQueue();

  // Read from disk every time: the user may edit the file while the app is running.
  const read = async (): Promise<{ accounts: StoredAccount[]; blocked?: string }> => {
    const file = await ensureAccountsFile(env);
    const result = await readJsonFile(file, decodeAccounts);
    if (result.status === "corrupt") {
      throw new Error(
        `accounts.json is damaged and could not be read (${result.reason}). It was left unchanged ` +
          `and a copy is saved as ${result.backupPath}. Fix ${file} and restart the app.`,
      );
    }
    if (result.status === "missing") {
      return { accounts: [] };
    }
    if (result.backupPath) {
      notices.add(`accounts.json: ${result.problem}. The original is saved as ${result.backupPath}`);
    }
    return { accounts: result.value, blocked: result.blocked };
  };

  /** One read-change-write at a time. */
  const change = (apply: (accounts: StoredAccount[]) => StoredAccount[]) =>
    queue(async () => {
      const { accounts, blocked } = await read();
      if (blocked) {
        throw new Error(blocked);
      }
      const next = apply(accounts);
      await writeFileAtomic(await ensureAccountsFile(env), JSON.stringify(next, null, 2));
      return next;
    });

  return {
    list: () => queue(async () => (await read()).accounts),
    /** The account as `add` or `update` would save it. Throws what they would, and writes nothing. */
    check: (input: unknown, originalId?: string) =>
      queue(async () => {
        const { accounts, blocked } = await read();
        if (blocked) {
          throw new Error(blocked);
        }
        if (originalId !== undefined) {
          indexOfAccount(accounts, originalId);
        }
        return validated(input, accounts, originalId);
      }),
    add: (input: unknown) => change((accounts) => [...accounts, validated(input, accounts)]),
    /** A different SteamID64 is a different Steam account, so its profile is forgotten. */
    update: (id64: string, input: unknown) =>
      change((accounts) => {
        const index = indexOfAccount(accounts, id64);
        const edited = validated(input, accounts, id64);
        const profile = edited.id64 === id64 ? accounts[index] : { steam_name: "", avatar_url: "" };
        const { steam_name, avatar_url } = profile;
        return accounts.map((account, at) => (at === index ? { ...edited, steam_name, avatar_url } : account));
      }),
    remove: (id64: string) =>
      change((accounts) => {
        const index = indexOfAccount(accounts, id64);
        return accounts.filter((_, at) => at !== index);
      }),
    updateProfiles: (profiles: Record<string, ProfileSummary>) =>
      change((accounts) =>
        accounts.map((account) => ({
          ...account,
          steam_name: profiles[account.id64]?.steamName || account.steam_name,
          avatar_url: profiles[account.id64]?.avatarUrl || account.avatar_url,
        })),
      ),
  };
};

export type AccountsStore = ReturnType<typeof createAccountsStore>;
