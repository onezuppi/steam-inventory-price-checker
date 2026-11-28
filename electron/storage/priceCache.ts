import path from "node:path";
import { decodeMap } from "./decode";
import { createJsonStore } from "./jsonStore";
import type { Notices } from "./notices";
import {
  isPriceRecord,
  MISSING_PRICE_TTL_SECONDS,
  PriceRecord,
  priceStatus,
  UNMARKETABLE_MISSING_TTL_SECONDS,
} from "./priceCacheRules";

export interface CachedPrice {
  price: number;
  /** Unix seconds. */
  updatedAt: number;
}

export interface PriceLookup {
  fresh: Record<string, CachedPrice>;
  /** Expired prices, usable if a refresh is impossible. */
  expired: Record<string, CachedPrice>;
  toFetch: string[];
}

export type FoundPrice = Pick<PriceRecord, "price" | "source" | "rawLowest" | "rawMedian">;

export const createPriceCache = (userDataDir: string, notices: Notices, now: () => number) => {
  const store = createJsonStore<Record<string, PriceRecord>>({
    file: path.join(userDataDir, "price_cache.json"),
    decode: (raw) => decodeMap(raw, isPriceRecord),
    empty: () => ({}),
    notices,
    indent: 2,
  });
  const nowSeconds = () => Math.floor(now() / 1000);
  const put = async (name: string, record: PriceRecord) =>
    void (await store.update((records) => ({ ...records, [name]: record })));

  return {
    async lookup(names: string[], unmarketable: ReadonlySet<string> = new Set()): Promise<PriceLookup> {
      const records = await store.load();
      const result: PriceLookup = { fresh: {}, expired: {}, toFetch: [] };
      for (const name of names) {
        const record = Object.hasOwn(records, name) ? records[name] : undefined;
        const missingTtl = unmarketable.has(name) ? UNMARKETABLE_MISSING_TTL_SECONDS : MISSING_PRICE_TTL_SECONDS;
        const status = priceStatus(record, nowSeconds(), missingTtl);
        if (record && record.price > 0) {
          const cached = { price: record.price, updatedAt: record.updatedAt };
          (status.fresh ? result.fresh : result.expired)[name] = cached;
        }
        if (status.needsFetch) {
          result.toFetch.push(name);
        }
      }
      return result;
    },
    savePrice: (name: string, found: FoundPrice) => put(name, { ...found, updatedAt: nowSeconds() }),
    /** Remembers that Steam has no price. A previously known price is kept as a fallback. */
    async saveMissing(name: string) {
      const previous = (await store.load())[name];
      const base =
        previous && previous.price > 0
          ? previous
          : { price: 0, source: "missing", rawLowest: "", rawMedian: "", updatedAt: nowSeconds() };
      await put(name, { ...base, missingAt: nowSeconds() });
    },
  };
};

export type PriceCache = ReturnType<typeof createPriceCache>;
