import type { PriceBook } from "../domain/results";
import { fetchAccounts, SteamAccountSource } from "./fetchAccounts";
import { applyKnownPrices, KnownPriceDeps } from "./knownPrices";
import { orderPriceRequests } from "./priceOrder";
import type { ProgressReporter } from "./progress";
import { applyPrices, itemDemand, ScanSession } from "./session";
import { fetchSteamPrices, SteamPricingDeps } from "./steamPricing";

export interface ScanDeps extends KnownPriceDeps, SteamPricingDeps {
  steam: SteamAccountSource;
}

export interface ScanContext {
  deps: ScanDeps;
  progress: ProgressReporter;
  signal: AbortSignal;
}

const rateLimitMessage = (waitMs: number) => `Steam rate limit reached, waiting ${Math.round(waitMs / 1000)} s`;

/**
 * Inventories first, each shown at once with every price that is already known.
 * Then the remaining Steam prices, most valuable first.
 */
export const runScan = async (session: ScanSession, saved: PriceBook, context: ScanContext): Promise<void> => {
  const { deps, progress, signal } = context;
  const request = {
    signal,
    onRateLimit: (waitMs: number) => progress.update({ message: rateLimitMessage(waitMs) }),
  };

  progress.update({
    stage: "inventory",
    message: "Collecting inventories",
    totalAccounts: session.targets.length,
  });
  await fetchAccounts(session, deps.steam, progress, request, async (snapshot) => {
    const names = Object.keys(snapshot.name_counts);
    await applyKnownPrices(session, saved, names, new Set(snapshot.unmarketable), context);
  });

  const demand = itemDemand(session);
  progress.update({ stage: "pricing", message: "Loading prices" });
  // Looked up again together: "cannot be sold" is only certain once every inventory is in.
  const names = [...demand.quantities.keys()];
  const toFetch = await applyKnownPrices(session, saved, names, demand.unmarketable, context);
  const queue = orderPriceRequests(toFetch, applyPrices(saved, session), demand);
  progress.publish({});
  await fetchSteamPrices(session, queue, { deps, progress, request }, demand.unmarketable);
  session.pricingDone = true;
};
