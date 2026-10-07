import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccountEntry,
  AccountStats,
  getAccountItems,
  getAccounts,
  getHistory,
  getStats,
  onProgress,
  ProgressFrame,
  refreshAccountProfiles as refreshAccountProfilesCmd,
  saveAccounts as saveAccountsCmd,
  startCollection,
} from "../api/electron";
import type { HistoryEntry, ItemRow } from "../types/models";

export type StatusFilter = "all" | "ok" | "error";

export interface Filters {
  status: StatusFilter;
  minValue: number;
  search: string;
}

const EMPTY_SUMMARY = {
  totalValue: 0,
  totalAccounts: 0,
  okAccounts: 0,
  errorAccounts: 0,
  missingPriceEntries: 0,
  totalItems: 0,
  changePercent: 0,
  lastUpdated: "",
};

const normalizeScanTarget = (accountId?: string) => {
  if (!accountId || accountId === "all") {
    return "all";
  }
  return accountId;
};

export const useCollection = () => {
  const [accounts, setAccounts] = useState<AccountEntry[]>([]);
  const [progress, setProgress] = useState<ProgressFrame | null>(null);
  const [stats, setStats] = useState<AccountStats[]>([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [filters, setFilters] = useState<Filters>({ status: "all", minValue: 0, search: "" });
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [items, setItems] = useState<ItemRow[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [isCollecting, setIsCollecting] = useState(false);
  const [scanQueue, setScanQueue] = useState<string[]>([]);
  const [activeScanTargetId, setActiveScanTargetId] = useState<string | null>(null);
  const profileRefreshAttempted = useRef<Set<string>>(new Set());

  const loadAccounts = useCallback(async () => {
    const list = await getAccounts();
    setAccounts(list);
  }, []);

  const persistAccounts = useCallback(
    async (list: AccountEntry[]) => {
      const saved = await saveAccountsCmd(list);
      setAccounts(saved);
      return saved;
    },
    [setAccounts]
  );

  const refreshStats = useCallback(async () => {
    const payload = await getStats();
    setStats(payload.rows || []);
    setSummary(payload.summary || EMPTY_SUMMARY);
    setHistory(await getHistory());
  }, []);

  const loadItems = useCallback(
    async (accountId: string) => {
      if (!accountId) {
        setItems([]);
        return;
      }
      const rows = await getAccountItems(accountId);
      setItems(rows);
    },
    [setItems]
  );

  const refreshAccountProfiles = useCallback(
    async (ids?: string[]) => {
      const saved = await refreshAccountProfilesCmd(ids);
      setAccounts(saved);
      return saved;
    },
    [setAccounts]
  );

  useEffect(() => {
    loadAccounts();
    refreshStats();
    const unsubscribe = onProgress((frame) => {
      setProgress(frame);
      if (frame.stage === "finished" || frame.stage === "error") {
        setIsCollecting(false);
        setActiveScanTargetId(null);
        refreshStats();
      } else if (frame.stage === "inventory" || frame.stage === "pricing") {
        setIsCollecting(true);
      }
    });
    return () => {
      unsubscribe();
    };
  }, [loadAccounts, refreshStats]);

  useEffect(() => {
    if (!accounts.length) {
      return;
    }

    const missingProfileIds = accounts
      .filter((account) => (!account.avatar_url || !account.steam_name) && !profileRefreshAttempted.current.has(account.id64))
      .map((account) => account.id64);

    if (!missingProfileIds.length) {
      return;
    }

    missingProfileIds.forEach((id) => profileRefreshAttempted.current.add(id));

    refreshAccountProfiles(missingProfileIds).catch(() => {
      // non-blocking background profile refresh
    });
  }, [accounts, refreshAccountProfiles]);

  useEffect(() => {
    if (!selectedAccountId) {
      setSelectedAccountId("all");
      return;
    }
    loadItems(selectedAccountId);
  }, [selectedAccountId, loadItems]);

  useEffect(() => {
    if (progress?.stage === "finished") {
      loadItems(selectedAccountId);
    }
  }, [progress?.stage, selectedAccountId, loadItems]);

  const filteredStats = useMemo(() => {
    return stats.filter((row) => {
      if (filters.status === "ok" && !row.ok) return false;
      if (filters.status === "error" && row.ok) return false;
      if (row.total_value_usd < filters.minValue) return false;
      if (filters.search && !row.nickname.toLowerCase().includes(filters.search.toLowerCase())) return false;
      return true;
    });
  }, [filters, stats]);

  useEffect(() => {
    if (selectedAccountId === "all") {
      return;
    }

    if (selectedAccountId && !accounts.some((account) => account.id64 === selectedAccountId)) {
      setSelectedAccountId("all");
    }
  }, [selectedAccountId, accounts]);

  useEffect(() => {
    const validIds = new Set(accounts.map((account) => account.id64));

    setScanQueue((prev) => prev.filter((target) => target === "all" || validIds.has(target)));

    if (activeScanTargetId && activeScanTargetId !== "all" && !validIds.has(activeScanTargetId)) {
      setActiveScanTargetId(null);
      setIsCollecting(false);
    }
  }, [accounts, activeScanTargetId]);

  const triggerCollection = useCallback(
    (accountId?: string) => {
      const target = normalizeScanTarget(accountId);

      setScanQueue((prev) => {
        if (activeScanTargetId === target || prev.includes(target)) {
          return prev;
        }
        return [...prev, target];
      });
    },
    [activeScanTargetId]
  );

  useEffect(() => {
    if (isCollecting || activeScanTargetId || scanQueue.length === 0) {
      return;
    }

    const [nextTarget, ...rest] = scanQueue;
    setScanQueue(rest);
    setActiveScanTargetId(nextTarget);
    setIsCollecting(true);

    const run = async () => {
      try {
        if (nextTarget === "all") {
          await startCollection();
        } else {
          await startCollection([nextTarget]);
        }
      } catch (error) {
        setIsCollecting(false);
        setActiveScanTargetId(null);
      }
    };

    run();
  }, [scanQueue, isCollecting, activeScanTargetId]);

  const scanOrderByAccountId = useMemo(() => {
    const order: Record<string, number> = {};
    let position = 1;

    if (activeScanTargetId) {
      order[activeScanTargetId] = position;
      position += 1;
    }

    scanQueue.forEach((target) => {
      if (!order[target]) {
        order[target] = position;
        position += 1;
      }
    });

    return order;
  }, [activeScanTargetId, scanQueue]);

  return {
    accounts,
    setAccounts,
    persistAccounts,
    progress,
    stats,
    summary,
    filters,
    setFilters,
    filteredStats,
    selectedAccountId,
    setSelectedAccountId,
    items,
    history,
    triggerCollection,
    refreshStats,
    isCollecting,
    loadItems,
    loadAccounts,
    refreshAccountProfiles,
    activeScanTargetId,
    scanOrderByAccountId,
  };
};
