const EventEmitter = require("events");
const { getAccounts, updateAccountProfiles } = require("./services/accounts");
const cache = require("./services/cache");
const { fetchInventory, fetchMarketPrice, fetchProfileSummary } = require("./services/steam");
const lisSkins = require("./services/lisSkins");
const history = require("./services/history");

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
let lastLisPriceMap = {};
let lastSteamPriceMap = {};
let lastPriceDetails = {};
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

  running = true;
  let accounts;
  let targetAccounts;
  try {
    accounts = await getAccounts();
    const selectedSet = Array.isArray(targetIds) && targetIds.length ? new Set(targetIds.map(String)) : null;
    targetAccounts = selectedSet ? accounts.filter((account) => selectedSet.has(account.id64)) : accounts;
    if (!targetAccounts.length) {
      throw new Error("no accounts selected for collection");
    }
  } catch (error) {
    running = false;
    progressState = { ...progressState, stage: "error", message: error.message, errors: [error.message] };
    emitProgress();
    throw error;
  }

  const previousStatsById = new Map(lastStats.map((row) => [row.id64, row]));
  // After an app restart nothing is in memory: fall back to the last saved scan so "change" is real.
  const lastSaved = (await history.getAll()).slice(-1)[0];
  const previousTotalValue = lastStats.length
    ? lastStats.reduce((acc, row) => acc + (row.ok ? row.total_value_usd : 0), 0)
    : lastSaved?.total || 0;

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
    progressState.message = "Loading LIS-SKINS prices";
    progressState.totalItems = uniqueItems.length;
    progressState.processedItems = 0;
    emitProgress();

    let lisPrices = new Map();
    let lisFetchedAt = Date.now();
    let lisPricesStale = false;
    let lisPricesAvailable = false;
    try {
      const lisResult = await lisSkins.getPrices(uniqueItems);
      lisPrices = lisResult.prices;
      lisFetchedAt = lisResult.fetchedAt;
      lisPricesStale = lisResult.stale;
      lisPricesAvailable = true;
      progressState.message = lisPricesStale ? "Using cached LIS-SKINS prices" : "LIS-SKINS prices loaded";
      emitProgress();
    } catch (error) {
      errors.push(`LIS-SKINS: ${error.message}`);
      progressState.message = "LIS-SKINS unavailable, using Steam prices";
      emitProgress();
    }

    const { cached, stale, staleEntries, missing } = await cache.getMany(uniqueItems);
    const steamPriceMap = { ...lastSteamPriceMap, ...cached };
    const priceMap = { ...lastPriceMap, ...cached };
    const lisPriceMap = { ...lastLisPriceMap };
    const priceDetails = { ...lastPriceDetails };

    Object.entries(cached).forEach(([name, price]) => {
      priceDetails[name] = {
        ...(priceDetails[name] || {}),
        steamPriceUpdatedAt: null,
        steamPriceStale: false,
      };
    });

    // Expired Steam prices stay as a fallback if the refresh below fails.
    Object.entries(staleEntries).forEach(([name, entry]) => {
      if (!(steamPriceMap[name] > 0)) {
        steamPriceMap[name] = entry.price;
        priceMap[name] = entry.price;
      }
      priceDetails[name] = {
        ...(priceDetails[name] || {}),
        steamPriceUpdatedAt: new Date(entry.updatedAt * 1000).toISOString(),
        steamPriceStale: true,
      };
    });

    uniqueItems.filter((name) => lisPrices.has(name)).forEach((name) => {
      const item = lisPrices.get(name);
      lisPriceMap[name] = item.price;
      priceDetails[name] = {
        ...(priceDetails[name] || {}),
        source: "LIS-SKINS",
        updatedAt: new Date(lisFetchedAt).toISOString(),
        stale: lisPricesStale,
        url: item.url,
        count: item.count,
      };
    });

    if (lisPricesAvailable) {
      uniqueItems.filter((name) => !lisPrices.has(name)).forEach((name) => {
        delete lisPriceMap[name];
      });
    }

    uniqueItems.filter((name) => !lisPrices.has(name)).forEach((name) => {
      if (Object.prototype.hasOwnProperty.call(steamPriceMap, name)) {
        priceMap[name] = steamPriceMap[name];
        priceDetails[name] = {
          ...(priceDetails[name] || {}),
          source: "Steam Market cache",
          updatedAt: staleEntries[name] ? new Date(staleEntries[name].updatedAt * 1000).toISOString() : null,
          stale: Boolean(staleEntries[name]),
          url: "",
          count: null,
        };
      }
    });

    const toResolve = [...new Set([...stale, ...missing])];

    for (const name of toResolve) {
      try {
        const { price, rawLowest, rawMedian, source } = await fetchMarketPrice(name);
        if (price > 0) {
          steamPriceMap[name] = price;
          priceMap[name] = price;
          await cache.upsert(name, price, source, rawLowest, rawMedian);
          priceDetails[name] = {
            ...(priceDetails[name] || {}),
            source: "Steam Market",
            ...(lisPrices.has(name)
              ? {
                  source: "LIS-SKINS",
                  steamPriceUpdatedAt: new Date().toISOString(),
                  steamPriceStale: false,
                }
              : {
                  updatedAt: new Date().toISOString(),
                  stale: false,
                  url: "",
                  count: null,
                }),
          };
        }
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
    lastLisPriceMap = lisPriceMap;
    lastSteamPriceMap = steamPriceMap;
    lastPriceDetails = priceDetails;

    const targetIdSet = new Set(targetAccounts.map((account) => account.id64));
    const nextRows = accounts.map((account) => {
      const profile = lastProfiles[account.id64] || {};
      const previousRow = previousStatsById.get(account.id64);
      const snapshot = lastInventory[account.id64];

      if (previousRow && !targetIdSet.has(account.id64)) {
        return previousRow;
      }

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

      const previousValue = previousRow?.total_value_usd || lastSaved?.accounts?.[account.id64] || 0;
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
    await history.append(nextRows).catch((error) => errors.push(`history: ${error.message}`));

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

function getPriceComparison(name) {
  const steamPrice = lastPriceMap[name] || lastSteamPriceMap[name] || 0;
  const lisPrice = lastLisPriceMap[name] || 0;
  return {
    price: steamPrice,
    steamPrice,
    lisPrice,
    pricePercentOfSteam: lisPrice > 0 && steamPrice > 0 ? parseFloat(((lisPrice / steamPrice) * 100).toFixed(2)) : null,
  };
}

function getAccountItems(accountId) {
  const accountsById = new Map(lastStats.map((row) => [row.id64, row.nickname]));

  if (accountId === "all") {
    const aggregate = new Map();

    Object.entries(lastInventory).forEach(([id64, snapshot]) => {
      const nickname = accountsById.get(id64) || id64;
      Object.entries(snapshot.name_counts || {}).forEach(([name, count]) => {
        const amount = Number(count || 0);
        const comparison = getPriceComparison(name);
        const total = comparison.steamPrice * amount;
        const lisTotal = comparison.lisPrice * amount;

        if (!aggregate.has(name)) {
          const priceDetails = lastPriceDetails[name] || {};
          aggregate.set(name, {
            name,
            amount: 0,
            price: comparison.price,
            steamPrice: comparison.steamPrice,
            lisPrice: comparison.lisPrice,
            pricePercentOfSteam: comparison.pricePercentOfSteam,
            total: 0,
            lisTotal: 0,
            accountCount: 0,
            accounts: [],
            priceSource: comparison.lisPrice > 0 ? "LIS-SKINS" : "Steam Market",
            priceUpdatedAt: priceDetails.updatedAt || null,
            priceStale: Boolean(priceDetails.stale),
            marketUrl: priceDetails.url || "",
            marketCount: priceDetails.count ?? null,
          });
        }

        const row = aggregate.get(name);
        row.amount += amount;
        row.price = comparison.price;
        row.steamPrice = comparison.steamPrice;
        row.lisPrice = comparison.lisPrice;
        row.pricePercentOfSteam = comparison.pricePercentOfSteam;
        row.total += total;
        row.lisTotal += lisTotal;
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
      const comparison = getPriceComparison(name);
      const priceDetails = lastPriceDetails[name] || {};
      return {
        name,
        amount,
        price: comparison.price,
        steamPrice: comparison.steamPrice,
        lisPrice: comparison.lisPrice,
        pricePercentOfSteam: comparison.pricePercentOfSteam,
        total: parseFloat((comparison.steamPrice * amount).toFixed(2)),
        lisTotal: parseFloat((comparison.lisPrice * amount).toFixed(2)),
        accountCount: 1,
        accounts: [
          {
            id64: accountId,
            nickname,
            amount,
            total: parseFloat((comparison.steamPrice * amount).toFixed(2)),
          },
        ],
        priceSource: comparison.lisPrice > 0 ? "LIS-SKINS" : "Steam Market",
        priceUpdatedAt: priceDetails.updatedAt || null,
        priceStale: Boolean(priceDetails.stale),
        marketUrl: priceDetails.url || "",
        marketCount: priceDetails.count ?? null,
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

module.exports = { startCollection, getStats, getHistory: history.getAll, getAccountItems, onProgress, isRunning, refreshAccountProfiles };
