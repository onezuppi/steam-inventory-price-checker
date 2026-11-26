import { fetchText, throwIfCancelled } from "../abort";

const REQUEST_TIMEOUT_MS = 25_000;
export const PRICE_LIST_URL = "https://lis-skins.com/market_export_json/csgo.json";
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface LisItem {
  price: number;
  unlockedPrice: number | null;
  url: string;
  count: number | null;
}

export interface Damage {
  /** Names that have a row without a readable price, and no readable row. */
  damaged: Set<string>;
  /** Some row cannot be told to belong to any item, so it may belong to any. */
  unnamedDamage: boolean;
}

export interface LisPriceList extends Damage {
  prices: Map<string, LisItem>;
  fetchedAt: number;
  /** The list could not be refreshed and an older copy is used. */
  stale: boolean;
}

const finiteOrNull = (value: unknown): number | null =>
  Number.isFinite(Number(value)) ? Number(value) : null;

const rowsOf = (payload: unknown) => {
  const items = Array.isArray(payload) ? payload : (payload as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? items : [];
};

const isPriced = (price: number) => Number.isFinite(price) && price > 0;

export const findDamage = (payload: unknown, prices: Map<string, LisItem>): Damage => {
  const damage: Damage = { damaged: new Set(), unnamedDamage: false };
  for (const item of rowsOf(payload)) {
    if (typeof item?.name !== "string" || !item.name) {
      damage.unnamedDamage = true;
    } else if (!isPriced(Number(item.price)) && !prices.has(item.name)) {
      damage.damaged.add(item.name);
    }
  }
  return damage;
};

export const parsePriceList = (payload: unknown): Map<string, LisItem> => {
  const prices = new Map<string, LisItem>();
  for (const item of rowsOf(payload)) {
    const price = Number(item?.price);
    if (typeof item?.name !== "string" || !isPriced(price)) {
      continue;
    }
    prices.set(item.name, {
      price,
      unlockedPrice: finiteOrNull(item.unlocked_price),
      url: typeof item.url === "string" ? item.url : "",
      count: finiteOrNull(item.count),
    });
  }
  return prices;
};

export const createLisSkins = (deps: { fetch: typeof fetch; now: () => number }) => {
  let latest: Omit<LisPriceList, "stale"> | null = null;

  const download = async (signal?: AbortSignal): Promise<Damage & { prices: Map<string, LisItem> }> => {
    const { ok, status, body } = await fetchText({
      fetch: deps.fetch,
      url: PRICE_LIST_URL,
      headers: { Accept: "application/json", "User-Agent": "SteamInventoryPriceChecker/0.1" },
      timeoutMs: REQUEST_TIMEOUT_MS,
      signal,
    });
    if (!ok) {
      throw new Error(`LIS-SKINS HTTP ${status}`);
    }
    const payload: unknown = JSON.parse(body);
    const prices = parsePriceList(payload);
    if (!prices.size) {
      throw new Error("LIS-SKINS returned an empty price list");
    }
    return { prices, ...findDamage(payload, prices) };
  };

  return {
    async getPrices(signal?: AbortSignal): Promise<LisPriceList> {
      if (latest && deps.now() - latest.fetchedAt <= CACHE_TTL_MS) {
        return { ...latest, stale: false };
      }
      try {
        latest = { ...(await download(signal)), fetchedAt: deps.now() };
        return { ...latest, stale: false };
      } catch (error) {
        throwIfCancelled(signal);
        if (latest) {
          return { ...latest, stale: true };
        }
        throw error;
      }
    },
  };
};

export type LisSkins = ReturnType<typeof createLisSkins>;
