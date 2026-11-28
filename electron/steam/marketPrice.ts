import type { FoundPrice } from "../storage/priceCache";
import { HttpStatusError, RequestContext, SteamHttp } from "./httpClient";
import { APP_ID } from "./inventory";
import { parsePrice } from "./parsePrice";

const USD_CURRENCY_ID = 1;

interface PriceOverview {
  success?: boolean;
  median_price?: string;
  lowest_price?: string;
}

export interface PriceRequest extends RequestContext {
  /** The inventory says no copy of this item can be sold. */
  unsellable?: boolean;
}

const NO_PRICE: FoundPrice = { price: 0, source: "missing", rawLowest: "", rawMedian: "" };

// Steam's reply for a name it has no market listing for. Outages use other statuses.
const isNoListing = (error: unknown) => error instanceof HttpStatusError && error.status === 500 && error.deniedByBody;

const askSteam = async (http: SteamHttp, url: string, context: PriceRequest): Promise<PriceOverview | null> => {
  const data = (await http.getJson(url, context)) as PriceOverview | null;
  if (data?.success !== true) {
    throw new Error("Steam did not answer the price request");
  }
  return data;
};

/**
 * A price of 0 means Steam confirmed that it has none: a successful answer without a price,
 * or, for an item that cannot be sold anyway, its "no listing" reply. Everything else is
 * thrown, so it is never cached or counted as "no price".
 */
export const fetchMarketPrice = async (
  http: SteamHttp,
  name: string,
  context: PriceRequest = {},
): Promise<FoundPrice> => {
  const params = new URLSearchParams({
    appid: String(APP_ID),
    currency: String(USD_CURRENCY_ID),
    market_hash_name: name,
  });
  const url = `https://steamcommunity.com/market/priceoverview/?${params}`;
  let data: PriceOverview | null;
  try {
    data = await askSteam(http, url, context);
  } catch (error) {
    if (context.unsellable && isNoListing(error)) {
      return NO_PRICE;
    }
    throw error;
  }
  const rawMedian = data?.median_price || "";
  const rawLowest = data?.lowest_price || "";
  const median = parsePrice(rawMedian);
  const lowest = parsePrice(rawLowest);
  if (median > 0) {
    return { price: median, source: "median_price", rawLowest, rawMedian };
  }
  if (lowest <= 0 && (rawMedian || rawLowest)) {
    throw new Error("Steam sent a price that could not be read");
  }
  return { price: lowest, source: lowest > 0 ? "lowest_price" : "missing", rawLowest, rawMedian };
};
