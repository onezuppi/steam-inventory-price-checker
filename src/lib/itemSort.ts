import type { ItemRow } from "../../shared/types";
import { dateTime } from "./format";

export type SortDirection = "asc" | "desc";

export interface Sort<K extends string> {
  key: K;
  direction: SortDirection;
}

export type ItemSortKey =
  | "name"
  | "amount"
  | "price"
  | "lisPrice"
  | "pricePercentOfSteam"
  | "total"
  | "lisTotal"
  | "accounts";

export type SellSortKey = "name" | "amount" | "price" | "pricePercentOfSteam" | "steamTotal" | "payout";

export type Provider = "lis" | "steam";

const TOP_SELL_LIMIT = 5;

/** Clicking the active column flips it; a new column starts descending, names ascending. */
export const nextSort = <K extends string>(current: Sort<K>, key: K): Sort<K> => {
  if (current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return { key, direction: key === "name" ? "asc" : "desc" };
};

export const itemAmount = (item: ItemRow, provider: Provider) =>
  provider === "lis" ? item.lisAmount : item.steamAmount;

/** The types behind a provider's values. The other provider's may come from a different scan. */
export const itemsOf = (items: ItemRow[], provider: Provider): ItemRow[] =>
  items.filter((item) => itemAmount(item, provider) > 0);

/** The accounts that hold the item in this provider's values. */
export const holdersOf = (item: ItemRow, provider: Provider) =>
  item.accounts.filter((entry) => (provider === "lis" ? entry.lisAmount : entry.steamAmount) > 0);

/** The chosen provider's price and total come first. */
export const itemColumns = (provider: Provider): { key: ItemSortKey; label: string }[] => {
  const prices: { key: ItemSortKey; label: string }[] = [
    { key: "price", label: "Steam" },
    { key: "lisPrice", label: "LIS" },
  ];
  const totals: { key: ItemSortKey; label: string }[] = [
    { key: "total", label: "Steam total" },
    { key: "lisTotal", label: "LIS total" },
  ];
  const lead = <T>(pair: T[]) => (provider === "lis" ? [...pair].reverse() : pair);
  return [
    { key: "name", label: "Item" },
    { key: "amount", label: "Qty" },
    ...lead(prices),
    { key: "pricePercentOfSteam", label: "LIS / Steam" },
    ...lead(totals),
  ];
};

export const itemDefaultSort = (provider: Provider): Sort<ItemSortKey> => ({
  key: provider === "lis" ? "lisTotal" : "total",
  direction: "desc",
});

type Compare = (a: ItemRow, b: ItemRow) => number;

const by = (read: (item: ItemRow) => number): Compare => (a, b) => read(a) - read(b);
const byName: Compare = (a, b) => a.name.localeCompare(b.name);
const byPercent = by((item) => item.pricePercentOfSteam ?? -1);

const ordered = (items: ItemRow[], compare: Compare, direction: SortDirection) => {
  const sorted = [...items].sort(compare);
  return direction === "desc" ? sorted.reverse() : sorted;
};

const itemComparators = (provider: Provider): Record<ItemSortKey, Compare> => ({
  name: byName,
  amount: by((item) => itemAmount(item, provider)),
  price: by((item) => item.steamPrice),
  lisPrice: by((item) => item.lisPrice),
  pricePercentOfSteam: byPercent,
  total: by((item) => item.total),
  lisTotal: by((item) => item.lisTotal),
  accounts: by((item) => holdersOf(item, provider).length),
});

export const sortItems = (items: ItemRow[], sort: Sort<ItemSortKey>, provider: Provider): ItemRow[] =>
  ordered(items, itemComparators(provider)[sort.key], sort.direction);

export const unitPrice = (item: ItemRow, provider: Provider) => (provider === "lis" ? item.lisPrice : item.steamPrice);

export const payout = (item: ItemRow, provider: Provider) => (provider === "lis" ? item.lisTotal : item.total);

/** The five largest payouts for the provider, in the order the user chose. */
export const topSellItems = (items: ItemRow[], provider: Provider, sort: Sort<SellSortKey>): ItemRow[] => {
  const largest = items
    .filter((item) => unitPrice(item, provider) > 0)
    .sort((a, b) => payout(b, provider) - payout(a, provider))
    .slice(0, TOP_SELL_LIMIT);
  const comparators: Record<SellSortKey, Compare> = {
    name: byName,
    amount: by((item) => itemAmount(item, provider)),
    price: by((item) => unitPrice(item, provider)),
    pricePercentOfSteam: byPercent,
    steamTotal: by((item) => item.total),
    payout: by((item) => payout(item, provider)),
  };
  return ordered(largest, comparators[sort.key], sort.direction);
};

/** Names the source of the chosen provider's price, and says when it is an earlier one. */
export const sourceLabel = (item: ItemRow, provider: Provider): string => {
  const name = provider === "lis" ? "LIS-SKINS" : "Steam Market";
  if (unitPrice(item, provider) <= 0) {
    return `No ${name} price`;
  }
  if (provider === "steam" && item.priceApproximate) {
    const since = item.steamPriceAt ? ` from ${dateTime.format(new Date(item.steamPriceAt))}` : "";
    return `${name} (approximate: last price${since})`;
  }
  const earlier = provider === "lis" ? item.lisStale : item.priceStale;
  return earlier ? `${name} (earlier price)` : name;
};
