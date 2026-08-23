const path = require("path");
const { promises: fs } = require("fs");
const { existsSync } = require("fs");
const { app } = require("electron");

const DEFAULT_ACCOUNTS_PATH = path.join(__dirname, "../../accounts.json");
const ACCOUNTS_FILENAME = "accounts.json";

function resolveAccountsDir() {
  if (app.isPackaged) {
    // Installed app: keep accounts.json near the executable.
    return path.dirname(app.getPath("exe"));
  }
  // Dev mode: keep accounts.json in the project root.
  return path.join(app.getAppPath());
}

async function ensureAccountsFile() {
  const folder = resolveAccountsDir();
  await fs.mkdir(folder, { recursive: true });
  const target = path.join(folder, ACCOUNTS_FILENAME);
  if (!existsSync(target)) {
    if (existsSync(DEFAULT_ACCOUNTS_PATH) && path.resolve(DEFAULT_ACCOUNTS_PATH) !== path.resolve(target)) {
      await fs.copyFile(DEFAULT_ACCOUNTS_PATH, target);
    } else {
      await fs.writeFile(target, "[]", "utf-8");
    }
  }
  return target;
}

function sanitize(account) {
  return {
    nickname: String(account.nickname || "").trim(),
    id64: String(account.id64 || "").trim(),
    steam_name: String(account.steam_name || "").trim(),
    avatar_url: String(account.avatar_url || "").trim(),
  };
}

async function getAccounts() {
  const target = await ensureAccountsFile();
  const content = await fs.readFile(target, "utf-8");
  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error("accounts file is invalid");
    }
    return parsed.map(sanitize).filter((entry) => entry.nickname && entry.id64);
  } catch (error) {
    return [];
  }
}

async function saveAccounts(accounts) {
  const target = await ensureAccountsFile();
  const normalized = (accounts || [])
    .map(sanitize)
    .filter((entry) => entry.nickname && entry.id64);
  await fs.writeFile(target, JSON.stringify(normalized, null, 2), "utf-8");
  return normalized;
}

async function updateAccountProfiles(profileById) {
  const current = await getAccounts();
  const updated = current.map((account) => {
    const profile = profileById[account.id64];
    if (!profile) {
      return account;
    }
    return {
      ...account,
      steam_name: String(profile.steamName || account.steam_name || "").trim(),
      avatar_url: String(profile.avatarUrl || account.avatar_url || "").trim(),
    };
  });
  return saveAccounts(updated);
}

module.exports = { getAccounts, saveAccounts, updateAccountProfiles };
