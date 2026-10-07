const path = require("path");
const { promises: fs } = require("fs");
const { app } = require("electron");

const CACHE_FILENAME = "price_cache.json";
const PRICE_TTL_SECONDS = 6 * 60 * 60;

let cacheData = null;
let cachePath = null;

async function ensureCache() {
  if (cachePath && cacheData) {
    return;
  }
  const folder = app.getPath("userData");
  await fs.mkdir(folder, { recursive: true });
  cachePath = path.join(folder, CACHE_FILENAME);
  try {
    const raw = await fs.readFile(cachePath, "utf-8");
    cacheData = JSON.parse(raw);
  } catch (error) {
    cacheData = {};
  }
}

function nowTs() {
  return Math.floor(Date.now() / 1000);
}

async function getMany(names = []) {
  await ensureCache();
  const cached = {};
  const stale = [];
  const staleEntries = {};
  const missing = [];
  const seen = new Set();
  for (const name of names) {
    seen.add(name);
    const record = cacheData[name];
    if (!record) {
      missing.push(name);
      continue;
    }
    if (nowTs() - (record.updatedAt || 0) > PRICE_TTL_SECONDS) {
      stale.push(name);
      if (record.price > 0) {
        staleEntries[name] = { price: record.price, updatedAt: record.updatedAt || 0 };
      }
      continue;
    }
    cached[name] = record.price;
  }
  for (const name in cacheData) {
    if (!seen.has(name)) {
      // keep other entries available for future use
    }
  }
  return { cached, stale, staleEntries, missing };
}

async function persistCache() {
  if (!cachePath) {
    return;
  }
  await fs.writeFile(cachePath, JSON.stringify(cacheData, null, 2), "utf-8");
}

async function upsert(name, price, source, rawLowest, rawMedian) {
  await ensureCache();
  cacheData[name] = {
    price,
    source,
    rawLowest,
    rawMedian,
    updatedAt: nowTs(),
  };
  await persistCache();
}

module.exports = { getMany, upsert };
