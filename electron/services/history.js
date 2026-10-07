const path = require("path");
const { promises: fs } = require("fs");
const { app } = require("electron");

const HISTORY_FILENAME = "scan_history.json";
const MAX_ENTRIES = 2000;

let entries = null;
let historyPath = null;

async function ensureHistory() {
  if (entries) {
    return;
  }
  const folder = app.getPath("userData");
  await fs.mkdir(folder, { recursive: true });
  historyPath = path.join(folder, HISTORY_FILENAME);
  try {
    entries = JSON.parse(await fs.readFile(historyPath, "utf-8"));
  } catch (error) {
    entries = [];
  }
}

async function getAll() {
  await ensureHistory();
  return entries;
}

// Entry: { ts, total, items, accounts: { id64: value } }. Accounts that were not scanned
// (or failed) carry their last known value, so partial scans keep the total comparable.
async function append(rows) {
  await ensureHistory();
  const last = entries[entries.length - 1];
  const accounts = {};
  let items = 0;
  for (const row of rows) {
    if (row.ok) {
      accounts[row.id64] = row.total_value_usd;
      items += row.assets_count;
    } else if (last?.accounts?.[row.id64] !== undefined) {
      accounts[row.id64] = last.accounts[row.id64];
    }
  }
  const total = Object.values(accounts).reduce((acc, value) => acc + value, 0);
  entries.push({
    ts: new Date().toISOString(),
    total: parseFloat(total.toFixed(2)),
    items,
    accounts,
  });
  if (entries.length > MAX_ENTRIES) {
    entries.splice(0, entries.length - MAX_ENTRIES);
  }
  await fs.writeFile(historyPath, JSON.stringify(entries), "utf-8");
}

module.exports = { getAll, append };
