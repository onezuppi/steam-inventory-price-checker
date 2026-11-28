import type { PriceBook } from "../domain/results";
import type { ItemDemand } from "./session";

/**
 * Orders Steam requests so that totals become complete, then accurate, as early as possible:
 * 1. no Steam price at all, but listed on LIS-SKINS: by the value that listing suggests;
 * 2. no price and no estimate;
 * 3. an expired Steam price that already counts, only needing a refresh: by value;
 * 4. no price, no estimate and not sellable, so most likely never priced.
 */
export const orderPriceRequests = (names: string[], prices: PriceBook, demand: ItemDemand): string[] => {
  const rank = (name: string) => {
    const quantity = demand.quantities.get(name) ?? 0;
    const steam = prices.steamPrices[name]?.price ?? 0;
    const lis = prices.lisPrices[name]?.price ?? 0;
    if (steam > 0) {
      return { tier: 2, value: steam * quantity };
    }
    if (lis > 0) {
      return { tier: 0, value: lis * quantity };
    }
    return { tier: demand.unmarketable.has(name) ? 3 : 1, value: quantity };
  };
  return names
    .map((name) => ({ name, ...rank(name) }))
    .sort((a, b) => a.tier - b.tier || b.value - a.value)
    .map((entry) => entry.name);
};
