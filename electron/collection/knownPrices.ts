import type { PriceBook } from "../domain/results";
import type { LisPriceList, LisSkins } from "../pricing/lisSkins";
import type { PriceCache, PriceLookup } from "../storage/priceCache";
import { throwIfCancelled } from "../abort";
import { errorMessage } from "./fetchAccounts";
import type { ProgressReporter } from "./progress";
import { ScanSession } from "./session";

export interface KnownPriceDeps {
  priceCache: PriceCache;
  lisSkins: LisSkins;
}

const toIso = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString();

const applyCache = (session: ScanSession, saved: PriceBook, names: string[], lookup: PriceLookup) => {
  for (const [name, cached] of Object.entries(lookup.fresh)) {
    session.steamUpdates[name] = { price: cached.price, updatedAt: toIso(cached.updatedAt), stale: false };
  }
  const toFetch = new Set(lookup.toFetch);
  // An older price still to be refreshed is a fallback. One that need not be asked again is kept
  // because Steam has just confirmed it lists none: that makes it the approximate current price.
  const earlierPrice = (name: string, price: number, updatedAt: string | null) =>
    toFetch.has(name) ? { price, updatedAt, stale: true } : { price, updatedAt, stale: false, approximate: true };
  for (const [name, cached] of Object.entries(lookup.expired)) {
    session.steamUpdates[name] = earlierPrice(name, cached.price, toIso(cached.updatedAt));
  }
  for (const name of names) {
    if (!Object.hasOwn(lookup.fresh, name) && !Object.hasOwn(lookup.expired, name)) {
      const earlier = Object.hasOwn(saved.steamPrices, name) ? saved.steamPrices[name] : undefined;
      if (earlier && earlier.price > 0) {
        session.steamUpdates[name] = earlierPrice(name, earlier.price, earlier.updatedAt);
      } else {
        session.steamUpdates[name] = { price: 0, updatedAt: null, stale: false };
      }
    }
  }
  for (const name of names) {
    session.priceStates.set(name, toFetch.has(name) ? "pending" : "resolved");
  }
};

const loadLisList = async (
  deps: KnownPriceDeps,
  progress: ProgressReporter,
  signal: AbortSignal,
): Promise<LisPriceList | null> => {
  progress.update({ message: "Loading LIS-SKINS prices" });
  try {
    const list = await deps.lisSkins.getPrices(signal);
    progress.update({ message: list.stale ? "Using cached LIS-SKINS prices" : "LIS-SKINS prices loaded" });
    return list;
  } catch (error) {
    throwIfCancelled(signal);
    progress.addError(`LIS-SKINS: ${errorMessage(error)}`);
    return null;
  }
};

// Without a list, accounts keep their earlier LIS-SKINS values as they are.
const applyLis = (session: ScanSession, names: string[]) => {
  const list = session.lisList;
  for (const name of names) {
    const item = list?.prices.get(name);
    if (list && item) {
      const { price, url, count } = item;
      const updatedAt = new Date(list.fetchedAt).toISOString();
      session.lisUpdates[name] = { price, url, count, updatedAt, stale: list.stale };
    } else if (list) {
      session.lisUpdates[name] = null;
      // A damaged row may be this item's: its absence then proves nothing.
      if (list.unnamedDamage || list.damaged.has(name)) {
        session.lisDoubtful.add(name);
      }
    }
  }
};

/** Everything that costs no Steam request: the price cache and the single LIS-SKINS list. */
export const applyKnownPrices = async (
  session: ScanSession,
  saved: PriceBook,
  names: string[],
  unmarketable: ReadonlySet<string>,
  context: { deps: KnownPriceDeps; progress: ProgressReporter; signal: AbortSignal },
): Promise<string[]> => {
  const lookup = await context.deps.priceCache.lookup(names, unmarketable);
  applyCache(session, saved, names, lookup);
  if (names.length) {
    if (session.lisList === undefined) {
      session.lisList = await loadLisList(context.deps, context.progress, context.signal);
    }
    applyLis(session, names);
  }
  return lookup.toFetch;
};
