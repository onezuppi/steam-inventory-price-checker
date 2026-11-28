// In-memory stand-in for Steam and LIS-SKINS, exposed as a `fetch` implementation.
import { holdUntilReleased, Hold } from "./hold";

export const IDS = ["76561198000000001", "76561198000000002", "76561198000000003"] as const;

export interface FakeSteam {
  /** id64 -> market hash name -> amount */
  inventories: Record<string, Record<string, number>>;
  /** Names missing here have no Steam price. */
  prices: Record<string, number>;
  /** LIS-SKINS price list; null means the service is down. */
  lis: Record<string, number> | null;
  unmarketable: Set<string>;
  failingInventories: Set<string>;
  /** Inventories that always report one more page. */
  endlessInventories: Set<string>;
  failingPrices: boolean;
  failingPriceNames: Set<string>;
  /** While set, every Steam request is answered with HTTP 429. */
  rateLimit: { retryAfter?: string; remaining: number } | null;
  /** Requests whose URL contains the text wait until released or aborted. */
  hold: Hold;
  requests: string[];
  steamRequests(): string[];
  /** Names asked from the Steam market, in order. */
  pricedNames(): string[];
  fetch: typeof fetch;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

// `more` is the cursor of the next page, if this one is not the last.
const inventoryPage = (counts: Record<string, number>, unmarketable: Set<string>, more?: string) => {
  const names = Object.keys(counts);
  return {
    success: 1,
    total_inventory_count: names.length,
    assets: names.map((name, index) => ({ classid: String(index), instanceid: "0", amount: String(counts[name]) })),
    descriptions: names.map((name, index) => ({
      classid: String(index),
      instanceid: "0",
      market_hash_name: name,
      marketable: unmarketable.has(name) ? 0 : 1,
    })),
    ...(more ? { more_items: 1, last_assetid: more } : {}),
  };
};

const answer = (fake: FakeSteam, url: URL): Response => {
  if (url.host === "lis-skins.com") {
    const items = Object.entries(fake.lis ?? {}).map(([name, price]) => ({ name, price }));
    return fake.lis ? json(items) : json([], 503);
  }
  if (fake.rateLimit && fake.rateLimit.remaining > 0) {
    fake.rateLimit.remaining -= 1;
    const { retryAfter } = fake.rateLimit;
    return json(null, 429, retryAfter ? { "Retry-After": retryAfter } : {});
  }
  if (url.pathname.startsWith("/market/priceoverview")) {
    const name = url.searchParams.get("market_hash_name") ?? "";
    if (fake.failingPrices || fake.failingPriceNames.has(name)) return new Response("<html>blocked</html>");
    const price = fake.prices[name];
    return json(price ? { success: true, median_price: `$${price.toFixed(2)}` } : { success: true });
  }
  if (url.pathname.startsWith("/inventory/")) {
    const id = url.pathname.split("/")[2];
    const counts = fake.inventories[id];
    if (fake.failingInventories.has(id)) return json(null, 403);
    if (!counts) return new Response("<!DOCTYPE html>");
    const next = fake.endlessInventories.has(id) ? `${url.searchParams.get("start_assetid") ?? ""}+` : undefined;
    return json(inventoryPage(counts, fake.unmarketable, next));
  }
  return new Response("<profile></profile>");
};

export const createFakeSteam = (): FakeSteam => {
  const fake: FakeSteam = {
    inventories: { [IDS[0]]: { "Case A": 1 }, [IDS[1]]: { "Case B": 1 }, [IDS[2]]: {} },
    prices: { "Case A": 100, "Case B": 100 },
    lis: null,
    unmarketable: new Set(),
    failingInventories: new Set(),
    endlessInventories: new Set(),
    failingPrices: false,
    failingPriceNames: new Set(),
    rateLimit: null,
    hold: holdUntilReleased(),
    requests: [],
    steamRequests: () => fake.requests.filter((url) => url.includes("steamcommunity.com")),
    pricedNames: () =>
      fake.requests
        .filter((url) => url.includes("priceoverview"))
        .map((url) => new URL(url).searchParams.get("market_hash_name") ?? ""),
    fetch: async (input, init) => {
      const url = new URL(String(input));
      fake.requests.push(url.toString());
      await fake.hold.wait(url.toString(), init?.signal ?? undefined);
      return answer(fake, url);
    },
  };
  return fake;
};
