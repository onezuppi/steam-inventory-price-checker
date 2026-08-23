const EventEmitter = require("events");
const { getAccounts, updateAccountProfiles } = require("./services/accounts");
const cache = require("./services/cache");
const { fetchInventory, fetchMarketPrice, fetchProfileSummary } = require("./services/steam");

const emitter = new EventEmitter();

let running = false;
let lastStats = [];
let lastSummary = {
  totalValue: 0,
  totalAccounts: 0,
  okAccounts: 0,
  errorAccounts: 0,
  missingPriceEntries: 0,
  totalItems: 0,
  changePercent: 0,
  lastUpdated: "",
};
let lastInventory = {};
let lastPriceMap = {};
let lastProfiles = {};
let progressState = {
  stage: "idle",
  message: "waiting",
  completedAccounts: 0,
  totalAccounts: 0,
  processedItems: 0,
  totalItems: 0,
  errors: [],
};

function emitProgress() {
  emitter.emit("progress", { ...progressState });
}

function buildSummary(rows, previousTotalValue) {
  const totalValue = rows.reduce((acc, row) => acc + (row.ok ? row.total_value_usd : 0), 0);
  const totalItems = rows.reduce((acc, row) => acc + (row.ok ? row.assets_count : 0), 0);
  const changePercent =
    previousTotalValue > 0 ? ((totalValue - previousTotalValue) / previousTotalValue) * 100 : totalValue > 0 ? 100 : 0;

  return {
    totalValue: parseFloat(totalValue.toFixed(2)),
    totalAccounts: rows.length,
    okAccounts: rows.filter((row) => row.ok).length,
    errorAccounts: rows.filter((row) => !row.ok).length,
    missingPriceEntries: rows.reduce((acc, row) => acc + (row.ok ? row.missing_prices : 0), 0),
    totalItems,
    changePercent: parseFloat(changePercent.toFixed(2)),
    lastUpdated: new Date().toISOString(),
  };
}

function buildDefaultRow(account, profile) {
  return {
    nickname: account.nickname,
    steam_name: profile?.steamName || "",
    avatar_url: profile?.avatarUrl || "",
    id64: account.id64,
    ok: false,
    total_value_usd: 0,
    previous_total_value_usd: 0,
    change_percent: 0,
    assets_count: 0,
    item_types: 0,
    missing_prices: 0,
    error: "not scanned yet",
  };
}

async function startCollection(targetIds) {
  if (running) {
    throw new Error("collection already running");
  }

  const accounts = await getAccounts();
  const selectedSet = Array.isArray(targetIds) && targetIds.length ? new Set(targetIds.map(String)) : null;
  const targetAccounts = selectedSet ? accounts.filter((account) => selectedSet.has(account.id64)) : accounts;

  if (!targetAccounts.length) {
    throw new Error("no accounts selected for collection");
  }

  const previousStatsById = new Map(lastStats.map((row) => [row.id64, row]));
  const previousTotalValue = lastStats.reduce((acc, row) => acc + (row.ok ? row.total_value_usd : 0), 0);

  running = true;
  progressState = {
    stage: "inventory",
    message: "Collecting inventories",
    completedAccounts: 0,
    totalAccounts: targetAccounts.length,
    processedItems: 0,
    totalItems: 0,
    errors: [],
  };
  emitProgress();

  const inventoryMap = {};
  const profileMap = {};
  const errors = [];

  try {
    for (let index = 0; index < targetAccounts.length; index += 1) {
      const account = targetAccounts[index];
      let inventoryError = null;
      try {
        const snapshot = await fetchInventory(account.id64);
        inventoryMap[account.id64] = snapshot;
      } catch (error) {
        inventoryError = error;
      }

      try {
        const profile = await fetchProfileSummary(account.id64);
        profileMap[account.id64] = profile;
      } catch (error) {
        // ignore profile failures; UI fallback avatar will be used
      }

      if (inventoryError) {
        errors.push(`${account.nickname}: ${inventoryError.message}`);
      }
      progressState.completedAccounts = index + 1;
      progressState.message = `Loaded ${account.nickname}`;
      emitProgress();
    }

    const uniqueItems = [
      ...new Set(
        Object.values(inventoryMap)
          .flatMap((snapshot) => Object.keys(snapshot.name_counts || {}))
      ),
    ];

    progressState.stage = "pricing";
    progressState.message = "Resolving prices";
    progressState.totalItems = uniqueItems.length;
    progressState.processedItems = 0;
    emitProgress();

    const { cached, stale, missing } = await cache.getMany(uniqueItems);
    const priceMap = { ...lastPriceMap, ...cached };
    const toResolve = [...new Set([...stale, ...missing])];

    for (const name of toResolve) {
      try {
        const { price, rawLowest, rawMedian, source } = await fetchMarketPrice(name);
        priceMap[name] = price;
        await cache.upsert(name, price, source, rawLowest, rawMedian);
      } catch (error) {
        errors.push(`price ${name}: ${error.message}`);
      }
      progressState.processedItems += 1;
      progressState.message = `Pricing ${progressState.processedItems}/${Math.max(progressState.totalItems, 1)}`;
      emitProgress();
    }

    lastInventory = {
      ...lastInventory,
      ...inventoryMap,
    };

    lastProfiles = {
      ...lastProfiles,
      ...profileMap,
    };

    lastPriceMap = priceMap;

    const nextRows = accounts.map((account) => {
      const profile = lastProfiles[account.id64] || {};
      const previousRow = previousStatsById.get(account.id64);
      const snapshot = lastInventory[account.id64];

      if (!snapshot) {
        const row = buildDefaultRow(account, profile);
        if (previousRow) {
          row.total_value_usd = previousRow.total_value_usd;
          row.previous_total_value_usd = previousRow.previous_total_value_usd || 0;
          row.change_percent = previousRow.change_percent || 0;
          row.assets_count = previousRow.assets_count;
          row.item_types = previousRow.item_types;
          row.missing_prices = previousRow.missing_prices;
          row.ok = previousRow.ok;
          row.error = previousRow.error;
        }
        return row;
      }

      let total = 0;
      let missingPrices = 0;
      for (const [name, count] of Object.entries(snapshot.name_counts || {})) {
        const price = priceMap[name] || 0;
        if (price <= 0) {
          missingPrices += 1;
        }
        total += price * (count || 0);
      }

      const previousValue = previousRow?.total_value_usd || 0;
      const changePercent =
        previousValue > 0 ? ((total - previousValue) / previousValue) * 100 : total > 0 ? 100 : 0;

      return {
        nickname: account.nickname,
        steam_name: profile.steamName || "",
        avatar_url: profile.avatarUrl || "",
        id64: account.id64,
        ok: true,
        total_value_usd: parseFloat(total.toFixed(2)),
        previous_total_value_usd: parseFloat(previousValue.toFixed(2)),
        change_percent: parseFloat(changePercent.toFixed(2)),
        assets_count: snapshot.assets_count,
        item_types: snapshot.item_types,
        missing_prices: missingPrices,
        error: null,
      };
    });

    lastStats = nextRows;
    lastSummary = buildSummary(nextRows, previousTotalValue);

    progressState = {
      stage: "finished",
      message: "Collection complete",
      completedAccounts: targetAccounts.length,
      totalAccounts: targetAccounts.length,
      processedItems: toResolve.length,
      totalItems: toResolve.length,
      errors,
    };
    emitProgress();
  } catch (error) {
    progressState = {
      stage: "error",
      message: error.message || "Collection failed",
      completedAccounts: progressState.completedAccounts,
      totalAccounts: progressState.totalAccounts,
      processedItems: progressState.processedItems,
      totalItems: progressState.totalItems,
      errors: [...errors, error.message || "unknown error"],
    };
    emitProgress();
    throw error;
  } finally {
    running = false;
  }
}

function getStats() {
  return { rows: lastStats, summary: lastSummary };
}

function getAccountItems(accountId) {
  const accountsById = new Map(lastStats.map((row) => [row.id64, row.nickname]));

  if (accountId === "all") {
    const aggregate = new Map();

    Object.entries(lastInventory).forEach(([id64, snapshot]) => {
      const nickname = accountsById.get(id64) || id64;
      Object.entries(snapshot.name_counts || {}).forEach(([name, count]) => {
        const amount = Number(count || 0);
        const price = lastPriceMap[name] || 0;
        const total = price * amount;

        if (!aggregate.has(name)) {
          aggregate.set(name, {
            name,
            amount: 0,
            price,
            total: 0,
            accountCount: 0,
            accounts: [],
          });
        }

        const row = aggregate.get(name);
        row.amount += amount;
        row.price = price;
        row.total += total;
        row.accounts.push({
          id64,
          nickname,
          amount,
          total: parseFloat(total.toFixed(2)),
        });
      });
    });

    return [...aggregate.values()]
      .map((item) => ({
        ...item,
        total: parseFloat(item.total.toFixed(2)),
        accountCount: item.accounts.length,
      }))
      .sort((a, b) => b.total - a.total);
  }

  const snapshot = lastInventory[accountId];
  if (!snapshot) {
    return [];
  }

  const nickname = accountsById.get(accountId) || accountId;

  return Object.entries(snapshot.name_counts || {})
    .map(([name, count]) => {
      const amount = Number(count || 0);
      const price = lastPriceMap[name] || 0;
      return {
        name,
        amount,
        price,
        total: parseFloat((price * amount).toFixed(2)),
        accountCount: 1,
        accounts: [
          {
            id64: accountId,
            nickname,
            amount,
            total: parseFloat((price * amount).toFixed(2)),
          },
        ],
      };
    })
    .sort((a, b) => b.total - a.total);
}

function isRunning() {
  return running;
}

function onProgress(callback) {
  emitter.on("progress", callback);
  return () => emitter.removeListener("progress", callback);
}

async function refreshAccountProfiles(targetIds) {
  const accounts = await getAccounts();
  const selectedSet = Array.isArray(targetIds) && targetIds.length ? new Set(targetIds.map(String)) : null;
  const targetAccounts = selectedSet ? accounts.filter((account) => selectedSet.has(account.id64)) : accounts;

  if (!targetAccounts.length) {
    return accounts;
  }

  const profileById = {};

  for (const account of targetAccounts) {
    try {
      const profile = await fetchProfileSummary(account.id64);
      if (profile?.avatarUrl || profile?.steamName) {
        profileById[account.id64] = profile;
      }
    } catch (error) {
      // Ignore profile fetch failures; keep existing values.
    }
  }

  if (!Object.keys(profileById).length) {
    return accounts;
  }

  const saved = await updateAccountProfiles(profileById);

  lastProfiles = {
    ...lastProfiles,
    ...profileById,
  };

  return saved;
}

module.exports = { startCollection, getStats, getAccountItems, onProgress, isRunning, refreshAccountProfiles };
