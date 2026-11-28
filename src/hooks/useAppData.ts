import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountEntry, AccountStats, HistoryEntry, SummaryPayload } from "../../shared/types";
import { readableError } from "../lib/messages";

const EMPTY_SUMMARY: SummaryPayload = {
  totalValue: 0,
  totalAccounts: 0,
  okAccounts: 0,
  errorAccounts: 0,
  missingPriceEntries: 0,
  totalItems: 0,
  lastUpdated: "",
};

export interface AppData {
  accounts: AccountEntry[];
  rows: AccountStats[];
  summary: SummaryPayload;
  history: HistoryEntry[];
  notices: string[];
  loadError: string | null;
  /** Grows with every reload, so dependent data knows when to reload too. */
  version: number;
}

const INITIAL: AppData = {
  accounts: [],
  rows: [],
  summary: EMPTY_SUMMARY,
  history: [],
  notices: [],
  loadError: null,
  version: 0,
};

const valueOf = <T,>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === "fulfilled" ? result.value : fallback;

/** Everything read from the main process. A part that fails to load keeps its previous value. */
export const useAppData = () => {
  const [data, setData] = useState<AppData>(INITIAL);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    const api = window.electronAPI;
    const [accounts, stats, history] = await Promise.allSettled([api.getAccounts(), api.getStats(), api.getHistory()]);
    // Read last: loading the files above is what produces notices.
    const notices = await api.getNotices();
    // Reloads can finish out of order. An older answer must not replace a newer one.
    if (request !== latestRequest.current) {
      return;
    }
    const failure = [accounts, stats, history].find((result) => result.status === "rejected");
    setData((previous) => {
      const shown = valueOf(stats, { rows: previous.rows, summary: previous.summary });
      return {
        accounts: valueOf(accounts, previous.accounts),
        rows: shown.rows,
        summary: shown.summary,
        history: valueOf(history, previous.history),
        notices,
        loadError: failure ? readableError(failure.reason) : null,
        version: previous.version + 1,
      };
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, refresh };
};
