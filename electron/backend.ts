import type { AccountEntry, HistoryEntry, ItemRow, ProgressFrame, Snapshot, StatsPayload } from "../shared/types";
import { createAccountOperations } from "./accountOperations";
import { createCollector } from "./collection/collector";
import { buildItemRows } from "./domain/items";
import { buildRows } from "./domain/rows";
import { breakdownGaps, itemsByScope } from "./domain/snapshot";
import { buildSummary } from "./domain/totals";
import { createLisSkins } from "./pricing/lisSkins";
import type { AppEnv } from "./storage/accountsLocation";
import { createAccountsStore } from "./storage/accountsStore";
import { createHistoryStore } from "./storage/historyStore";
import { createNotices } from "./storage/notices";
import { createPriceCache } from "./storage/priceCache";
import { createResultsStore } from "./storage/resultsStore";
import { createSteamHttp, HttpDeps } from "./steam/httpClient";
import { fetchInventory } from "./steam/inventory";
import { fetchMarketPrice } from "./steam/marketPrice";
import { fetchProfile } from "./steam/profile";

export interface BackendOptions extends HttpDeps {
  env: AppEnv;
}

export interface Backend extends ReturnType<typeof createAccountOperations> {
  getAccounts(): Promise<AccountEntry[]>;
  getSnapshot(): Promise<Snapshot>;
  getStats(): Promise<StatsPayload>;
  getHistory(): Promise<HistoryEntry[]>;
  getAccountItems(accountId: string): Promise<ItemRow[]>;
  getNotices(): Promise<string[]>;
  /** Resolves when the scan is over, cancelled included. Progress goes to `onProgress`. */
  scan(targetIds?: string[]): Promise<void>;
  cancelScan(): void;
  isScanning(): boolean;
  onProgress(listener: (frame: ProgressFrame) => void): () => void;
}

/** Wires the application together. Electron is not needed, so tests use it directly. */
export const createBackend = ({ env, ...deps }: BackendOptions): Backend => {
  const notices = createNotices();
  const accounts = createAccountsStore(env, notices);
  const results = createResultsStore(env.userDataDir, notices);
  const history = createHistoryStore(env.userDataDir, notices);
  const priceCache = createPriceCache(env.userDataDir, notices, deps.now);
  const http = createSteamHttp(deps);

  const collector = createCollector({
    accounts,
    results,
    history,
    priceCache,
    lisSkins: createLisSkins(deps),
    now: deps.now,
    steam: {
      fetchInventory: (id, context) => fetchInventory(http, id, context),
      fetchProfile: (id, signal) => fetchProfile(http, id, signal),
    },
    fetchMarketPrice: (name, context) => fetchMarketPrice(http, name, context),
  });

  // A point saved with the results but missing from history is added at the next read that can.
  // It costs no write when nothing is missing. The notice is fixed text, so it is not repeated.
  const recoverHistory = () =>
    results
      .load()
      .then((saved) => history.appendMissing(saved.unrecorded))
      .catch(() =>
        notices.add(
          "The scan history cannot be read or written right now. Saved results are kept, " +
            "and a missing point is added once it works again.",
        ),
      );

  /** Saved results, overlaid with a running scan. */
  const currentView = async () => {
    await recoverHistory();
    const saved = await results.load();
    // Saved results can be shown without it. getHistory reports why it cannot be read.
    const entries = await history.getAll().catch(() => []);
    const listed = await accounts.list();
    return { ...collector.preview(saved, buildRows(listed, saved.rows, entries)), listed, entries };
  };

  const statsOf = ({ rows, results: shown, entries }: Awaited<ReturnType<typeof currentView>>): StatsPayload => ({
    rows,
    summary: buildSummary(rows, shown.lastUpdated, entries),
  });

  return {
    ...createAccountOperations({
      accounts,
      results,
      notices,
      fetchProfile: (id) => fetchProfile(http, id),
      onListing: collector.relist,
    }),
    getAccounts: accounts.list,
    async getSnapshot() {
      const view = await currentView();
      return {
        accounts: view.listed,
        stats: statsOf(view),
        items: itemsByScope(view.listed, view.results),
        withoutBreakdown: breakdownGaps(view.rows, view.results.valuations),
      };
    },
    getStats: async () => statsOf(await currentView()),
    async getHistory() {
      await recoverHistory();
      return history.getAll();
    },
    async getAccountItems(accountId) {
      const { results: shown, listed } = await currentView();
      return buildItemRows(accountId, listed, shown);
    },
    getNotices: async () => notices.list(),
    scan: collector.start,
    cancelScan: () => void collector.cancel(),
    isScanning: collector.isRunning,
    onProgress: collector.onProgress,
  };
};
