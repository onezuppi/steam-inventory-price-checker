import { throwIfCancelled } from "../abort";
import type { RequestContext } from "../steam/httpClient";
import type { PriceRequest } from "../steam/marketPrice";
import { SteamBlockedError } from "../steam/rateLimit";
import type { FoundPrice, PriceCache } from "../storage/priceCache";
import { errorMessage } from "./fetchAccounts";
import type { ProgressReporter } from "./progress";
import type { ScanSession } from "./session";

export interface SteamPricingDeps {
  priceCache: PriceCache;
  fetchMarketPrice(name: string, context: PriceRequest): Promise<FoundPrice>;
  now: () => number;
}

interface PricingContext {
  deps: SteamPricingDeps;
  progress: ProgressReporter;
  request: RequestContext;
}

const refreshPrice = async (
  session: ScanSession,
  name: string,
  { deps, request, progress }: PricingContext,
  unsellable: boolean,
) => {
  const found = await deps.fetchMarketPrice(name, { ...request, unsellable });
  session.priceStates.set(name, "resolved");
  const updatedAt = new Date(deps.now()).toISOString();
  const earlier = session.steamUpdates[name];
  if (found.price > 0) {
    session.steamUpdates[name] = { price: found.price, updatedAt, stale: false };
  } else if (earlier && earlier.price > 0) {
    // Steam confirms it lists no price now: the last known one counts, marked and with its date.
    session.steamUpdates[name] = { price: earlier.price, updatedAt: earlier.updatedAt, stale: false, approximate: true };
  } else {
    session.steamUpdates[name] = { price: 0, updatedAt, stale: false };
  }
  // The answer counts even if remembering it fails.
  const remember = found.price > 0 ? deps.priceCache.savePrice(name, found) : deps.priceCache.saveMissing(name);
  await remember.catch((error) => progress.addError(`price cache: ${errorMessage(error)}`));
};

/** Asks Steam for each name in turn, publishing after every answer. */
export const fetchSteamPrices = async (
  session: ScanSession,
  queue: string[],
  context: PricingContext,
  unsellable: ReadonlySet<string>,
) => {
  const { progress, request } = context;
  progress.update({ totalItems: queue.length, processedItems: 0 });
  for (const [index, name] of queue.entries()) {
    throwIfCancelled(request.signal);
    try {
      await refreshPrice(session, name, context, unsellable.has(name));
    } catch (error) {
      throwIfCancelled(request.signal);
      if (error instanceof SteamBlockedError) {
        const rest = queue.slice(index);
        rest.forEach((unasked) => session.priceStates.set(unasked, "failed"));
        progress.addError(`Stopped loading Steam prices, ${rest.length} not loaded. ${error.message}`);
        return;
      }
      session.priceStates.set(name, "failed");
      progress.addError(`price ${name}: ${errorMessage(error)}`);
    }
    const message = `Pricing ${index + 1}/${queue.length}`;
    progress.publish({ processedItems: index + 1, message });
  }
};
