import type { AccountEntry } from "../../shared/types";
import type { InventorySnapshot, LisQuote, PriceBook, SteamQuote } from "../domain/results";
import type { LisPriceList } from "../pricing/lisSkins";

/** resolved: Steam has answered (or the cache is fresh). failed: asking did not work. */
export type PriceState = "pending" | "resolved" | "failed";

export interface AccountFetch {
  snapshot: InventorySnapshot | null;
  error: string | null;
}

/** What a running scan has learned so far. Nothing in it is saved until the scan commits. */
export interface ScanSession {
  targets: AccountEntry[];
  scannedAt: string;
  fetched: Map<string, AccountFetch>;
  /** The account whose inventory is being read. Still set after a cancel that interrupted it. */
  reading: string | null;
  /** IDs listed anew since the scan began: what it learned belongs to the earlier listing. */
  relisted: ReadonlySet<string>;
  priceStates: Map<string, PriceState>;
  /** Changes to lay over the saved prices. A null LIS quote means "not listed". */
  steamUpdates: Record<string, SteamQuote>;
  lisUpdates: Record<string, LisQuote | null>;
  /** Names whose absence from the LIS-SKINS list may be due to damaged rows. */
  lisDoubtful: Set<string>;
  /** undefined until asked for, null when LIS-SKINS could not be loaded. */
  lisList?: LisPriceList | null;
  pricingDone: boolean;
}

export const createSession = (
  targets: AccountEntry[],
  scannedAt: string,
  relisted: ReadonlySet<string> = new Set(),
): ScanSession => ({
  targets,
  scannedAt,
  fetched: new Map(),
  reading: null,
  relisted,
  priceStates: new Map(),
  steamUpdates: {},
  lisUpdates: {},
  lisDoubtful: new Set(),
  pricingDone: false,
});

export const applyPrices = (saved: PriceBook, session: ScanSession): PriceBook => {
  const lisPrices = { ...saved.lisPrices };
  for (const [name, quote] of Object.entries(session.lisUpdates)) {
    if (quote) {
      lisPrices[name] = quote;
    } else {
      delete lisPrices[name];
    }
  }
  return { steamPrices: { ...saved.steamPrices, ...session.steamUpdates }, lisPrices };
};

const snapshotsOf = (session: ScanSession): InventorySnapshot[] =>
  [...session.fetched.values()].flatMap(({ snapshot }) => (snapshot ? [snapshot] : []));

export interface ItemDemand {
  /** name -> how many copies the scanned accounts hold */
  quantities: Map<string, number>;
  /** Names that cannot be sold from any scanned account. */
  unmarketable: Set<string>;
}

export const itemDemand = (session: ScanSession): ItemDemand => {
  const quantities = new Map<string, number>();
  const marketable = new Set<string>();
  for (const snapshot of snapshotsOf(session)) {
    const unsellable = new Set(snapshot.unmarketable);
    for (const [name, count] of Object.entries(snapshot.name_counts)) {
      quantities.set(name, (quantities.get(name) ?? 0) + count);
      if (!unsellable.has(name)) {
        marketable.add(name);
      }
    }
  }
  return { quantities, unmarketable: new Set([...quantities.keys()].filter((name) => !marketable.has(name))) };
};
