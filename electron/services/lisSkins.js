const REQUEST_TIMEOUT_MS = 25_000;
const PRICE_LIST_URL = "https://lis-skins.com/market_export_json/csgo.json";
const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedPrices = null;
let cachedAt = 0;

function parsePriceList(payload) {
  const rawItems = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
  const prices = new Map();

  rawItems.forEach((item) => {
    if (!item || typeof item.name !== "string") {
      return;
    }

    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) {
      return;
    }

    prices.set(item.name, {
      price,
      unlockedPrice: Number.isFinite(Number(item.unlocked_price)) ? Number(item.unlocked_price) : null,
      url: typeof item.url === "string" ? item.url : "",
      count: Number.isFinite(Number(item.count)) ? Number(item.count) : null,
    });
  });

  return prices;
}

async function fetchPriceList() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(PRICE_LIST_URL, {
      headers: {
        Accept: "application/json",
        "User-Agent": "SteamInventoryPriceChecker/0.1",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`LIS-SKINS HTTP ${response.status}`);
    }

    const payload = await response.json();
    const prices = parsePriceList(payload);
    if (!prices.size) {
      throw new Error("LIS-SKINS returned an empty price list");
    }

    cachedPrices = prices;
    cachedAt = Date.now();
    return { prices, fetchedAt: cachedAt, stale: false };
  } catch (error) {
    if (cachedPrices?.size) {
      return { prices: cachedPrices, fetchedAt: cachedAt, stale: true };
    }

    if (error?.name === "AbortError") {
      throw new Error("LIS-SKINS price list request timed out");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function getPrices(names = []) {
  if (!names.length) {
    return { prices: new Map(), fetchedAt: Date.now(), stale: false };
  }

  if (cachedPrices && Date.now() - cachedAt <= CACHE_TTL_MS) {
    return { prices: cachedPrices, fetchedAt: cachedAt, stale: false };
  }

  return fetchPriceList(names);
}

module.exports = { PRICE_LIST_URL, parsePriceList, getPrices };
