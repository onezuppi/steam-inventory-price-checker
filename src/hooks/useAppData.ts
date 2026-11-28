import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryEntry, Snapshot } from "../../shared/types";
import { readableError } from "../lib/messages";

const EMPTY_SNAPSHOT: Snapshot = {
  accounts: [],
  stats: {
    rows: [],
    summary: {
      totalValue: 0,
      totalAccounts: 0,
      okAccounts: 0,
      errorAccounts: 0,
      missingPriceEntries: 0,
      totalItems: 0,
      lastUpdated: "",
    },
  },
  items: {},
  withoutBreakdown: { steam: [], lis: [] },
};

export interface AppData {
  /** Everything the headline and the tables show, replaced only as a whole. */
  snapshot: Snapshot;
  history: HistoryEntry[];
  notices: string[];
  loadError: string | null;
}

const INITIAL: AppData = { snapshot: EMPTY_SNAPSHOT, history: [], notices: [], loadError: null };

const valueOf = <T,>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === "fulfilled" ? result.value : fallback;

/** Everything read from the main process. A part that fails to load keeps its previous value. */
export const useAppData = () => {
  const [data, setData] = useState<AppData>(INITIAL);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    const api = window.electronAPI;
    const [snapshot, history] = await Promise.allSettled([api.getSnapshot(), api.getHistory()]);
    // Read last: loading the files above is what produces notices.
    const notices = await api.getNotices();
    // Reloads can finish out of order. An older answer must not replace a newer one.
    if (request !== latestRequest.current) {
      return;
    }
    const failure = [snapshot, history].find((result) => result.status === "rejected");
    setData((previous) => ({
      snapshot: valueOf(snapshot, previous.snapshot),
      history: valueOf(history, previous.history),
      notices,
      loadError: failure ? readableError(failure.reason) : null,
    }));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, refresh };
};
