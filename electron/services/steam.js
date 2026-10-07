const AbortController = globalThis.AbortController;

const APP_ID = 730;
const CONTEXT_ID = 2;
const LANG = "english";
const CURRENCY = 1;
const INVENTORY_PAGE_SIZE = 2000;
const GLOBAL_MIN_DELAY_MS = 4200;
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_RETRIES = 5;

let lastRequestTs = 0;

async function gate() {
  const now = Date.now();
  const delta = now - lastRequestTs;
  if (delta < GLOBAL_MIN_DELAY_MS) {
    await new Promise((resolve) => setTimeout(resolve, GLOBAL_MIN_DELAY_MS - delta));
  }
  lastRequestTs = Date.now();
}

async function fetchJson(url, { inventoryRequest = false } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    await gate();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Accept": "application/json,text/plain;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (inventoryRequest && [400, 403, 404].includes(response.status)) {
        const body = await response.text();
        const err = new Error(`Inventory HTTP ${response.status}: ${body}`);
        err.fatal = true;
        throw err;
      }
      if (response.status === 429) {
        lastError = new Error("rate limited");
        if (attempt < MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
          continue;
        }
        throw lastError;
      }
      if (response.status >= 500) {
        if (attempt < MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
          continue;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      return JSON.parse(text);
    } catch (error) {
      clearTimeout(timeout);
      if (error.name === "AbortError") {
        lastError = new Error("request timeout");
      } else {
        lastError = error;
      }
      if (error.fatal || attempt >= MAX_RETRIES) {
        throw lastError;
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  throw lastError;
}

async function fetchInventory(steamId) {
  const assets = [];
  const descriptions = {};
  let startAssetId = null;
  for (let page = 0; page < 50; page += 1) {
    const params = new URLSearchParams({
      l: LANG,
      count: INVENTORY_PAGE_SIZE.toString(),
    });
    if (startAssetId) {
      params.set("start_assetid", startAssetId);
    }
    const url = `https://steamcommunity.com/inventory/${steamId}/${APP_ID}/${CONTEXT_ID}?${params}`;
    const data = await fetchJson(url, { inventoryRequest: true });
    if (!data.success || data.success !== 1) {
      throw new Error("inventory unavailable");
    }
    (data.assets || []).forEach((asset) => assets.push(asset));
    (data.descriptions || []).forEach((desc) => {
      const key = `${desc.classid}_${desc.instanceid}`;
      descriptions[key] = desc;
    });
    if (!data.more_items) {
      break;
    }
    startAssetId = data.last_assetid;
    if (!startAssetId) {
      break;
    }
  }
  const nameCounts = {};
  assets.forEach((asset) => {
    const key = `${asset.classid}_${asset.instanceid}`;
    const desc = descriptions[key];
    if (!desc) {
      return;
    }
    const name = desc.market_hash_name;
    if (!name) {
      return;
    }
    const amount = Number(asset.amount || 1);
    nameCounts[name] = (nameCounts[name] || 0) + amount;
  });
  return {
    assets_count: assets.length,
    item_types: Object.keys(nameCounts).length,
    name_counts: nameCounts,
  };
}

function extractXmlValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, "i"));
  if (!match || !match[1]) {
    return "";
  }
  return match[1].replace("<![CDATA[", "").replace("]]>", "").trim();
}

async function fetchProfileSummary(steamId) {
  const url = `https://steamcommunity.com/profiles/${steamId}/?xml=1`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    await gate();
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/xml,text/xml;q=0.9,*/*;q=0.8",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!response.ok) {
      return { steamName: "", avatarUrl: "" };
    }
    const xml = await response.text();
    return {
      steamName: extractXmlValue(xml, "steamID"),
      avatarUrl: extractXmlValue(xml, "avatarFull"),
    };
  } catch (error) {
    clearTimeout(timeout);
    return { steamName: "", avatarUrl: "" };
  }
}

function parsePrice(priceText) {
  if (!priceText || typeof priceText !== "string") {
    return 0;
  }
  const cleaned = priceText.replace("\u00a0", "").replace(/\s+/g, "");
  const filtered = cleaned
    .split("")
    .filter((ch) => /\d/.test(ch) || ch === "," || ch === ".")
    .join("");
  if (!filtered) {
    return 0;
  }
  const normalized =
    filtered.lastIndexOf(",") > filtered.lastIndexOf(".")
      ? filtered.replace(/\./g, "").replace(",", ".")
      : filtered.replace(/,/g, "");
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function fetchMarketPrice(name) {
  const params = new URLSearchParams({
    appid: APP_ID.toString(),
    currency: CURRENCY.toString(),
    market_hash_name: name,
  });
  const url = `https://steamcommunity.com/market/priceoverview/?${params}`;
  const data = await fetchJson(url);
  if (!data || !data.success) {
    return { price: 0, source: "missing", rawLowest: "", rawMedian: "" };
  }
  const rawMedian = data.median_price || "";
  const rawLowest = data.lowest_price || "";
  const medianPrice = parsePrice(rawMedian);
  const lowestPrice = parsePrice(rawLowest);
  if (medianPrice > 0) {
    return { price: medianPrice, source: "median_price", rawLowest, rawMedian };
  }
  if (lowestPrice > 0) {
    return { price: lowestPrice, source: "lowest_price", rawLowest, rawMedian };
  }
  return { price: 0, source: "missing", rawLowest, rawMedian };
}

module.exports = { fetchInventory, fetchMarketPrice, fetchProfileSummary };
