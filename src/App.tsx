import { Avatar, Modal, Stack, Text, TextInput } from "@mantine/core";
import React, { useMemo, useState } from "react";
import HistoryChart from "./components/HistoryChart";
import { useCollection } from "./hooks/useCollection";
import type { AccountStats, HistoryEntry, ItemRow } from "./types/models";

type SortKey = "name" | "amount" | "price" | "lisPrice" | "pricePercentOfSteam" | "total" | "lisTotal" | "accounts";
type RecommendationSortKey = "name" | "amount" | "price" | "pricePercentOfSteam" | "steamTotal" | "payout";
type Provider = "lis" | "steam";

const PROVIDERS: { id: Provider; label: string }[] = [
  { id: "lis", label: "LIS-SKINS" },
  { id: "steam", label: "Steam" },
];

const readProvider = (): Provider => {
  try {
    return localStorage.getItem("price-provider") === "steam" ? "steam" : "lis";
  } catch {
    return "lis";
  }
};
type SortDirection = "asc" | "desc";
type Range = "7d" | "30d" | "all";

const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "7d", label: "7d", days: 7 },
  { id: "30d", label: "30d", days: 30 },
  { id: "all", label: "All", days: Infinity },
];

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const signedCurrency = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${currency.format(Math.abs(value))}`;

const signedPercent = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value).toFixed(2)}%`;

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const toneOf = (value: number) => (value > 0 ? "gain" : value < 0 ? "loss" : "flat");

const pointValue = (entry: HistoryEntry, scope: string): number | undefined =>
  scope === "all" ? entry.total : entry.accounts[scope];

const App = () => {
  const {
    accounts,
    persistAccounts,
    progress,
    summary,
    selectedAccountId,
    setSelectedAccountId,
    items,
    history,
    triggerCollection,
    isCollecting,
    stats,
    refreshStats,
    refreshAccountProfiles,
    activeScanTargetId,
    scanOrderByAccountId,
  } = useCollection();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [newId64, setNewId64] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("total");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [recommendationSortKey, setRecommendationSortKey] = useState<RecommendationSortKey>("payout");
  const [provider, setProvider] = useState<Provider>(readProvider);
  const [recommendationSortDirection, setRecommendationSortDirection] = useState<SortDirection>("desc");
  const [range, setRange] = useState<Range>("all");

  const statsById = useMemo(() => new Map(stats.map((row) => [row.id64, row])), [stats]);
  const accountsById = useMemo(() => new Map(accounts.map((account) => [account.id64, account])), [accounts]);

  const selectedAccount = useMemo<AccountStats | null>(() => {
    if (selectedAccountId === "all") {
      return null;
    }
    return statsById.get(selectedAccountId) || null;
  }, [selectedAccountId, statsById]);

  const scopeTitle =
    selectedAccountId === "all" ? "All accounts" : accountsById.get(selectedAccountId)?.nickname || selectedAccountId;

  const activeScanTitle = useMemo(() => {
    if (!activeScanTargetId) {
      return "";
    }
    if (activeScanTargetId === "all") {
      return "all accounts";
    }
    return accounts.find((account) => account.id64 === activeScanTargetId)?.nickname || activeScanTargetId;
  }, [activeScanTargetId, accounts]);

  // History for the selected scope: one point per scan that knew this account.
  const scopeHistory = useMemo(() => {
    return history
      .map((entry) => ({ ts: entry.ts, value: pointValue(entry, selectedAccountId), items: entry.items }))
      .filter((point): point is { ts: string; value: number; items: number } => point.value !== undefined);
  }, [history, selectedAccountId]);

  const visibleHistory = useMemo(() => {
    const days = RANGES.find((entry) => entry.id === range)?.days ?? Infinity;
    if (!Number.isFinite(days)) {
      return scopeHistory;
    }
    const cutoff = Date.now() - days * 86_400_000;
    const inRange = scopeHistory.filter((point) => new Date(point.ts).getTime() >= cutoff);
    // A single point draws nothing; keep the last scan before the window so the line has a start.
    return inRange.length >= 2 ? inRange : scopeHistory.slice(-2);
  }, [scopeHistory, range]);

  const hasLiveScan = Boolean(summary.lastUpdated);
  const lastPoint = scopeHistory[scopeHistory.length - 1];
  const previousPoint = scopeHistory[scopeHistory.length - 2];

  const headline = useMemo(() => {
    const live = selectedAccount ? selectedAccount.total_value_usd : summary.totalValue;
    const value = hasLiveScan || !lastPoint ? live : lastPoint.value;
    const assets = selectedAccount
      ? selectedAccount.assets_count
      : hasLiveScan || !lastPoint
        ? summary.totalItems
        : lastPoint.items;
    const delta = lastPoint && previousPoint ? lastPoint.value - previousPoint.value : null;
    const deltaPercent = delta !== null && previousPoint.value > 0 ? (delta / previousPoint.value) * 100 : null;
    return { value, assets, delta, deltaPercent };
  }, [selectedAccount, summary, hasLiveScan, lastPoint, previousPoint]);

  const lastScanAt = lastPoint?.ts || summary.lastUpdated;

  const sortedItems = useMemo(() => {
    const prepared = [...items];
    prepared.sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name);
      if (sortKey === "amount") return a.amount - b.amount;
      if (sortKey === "price") return a.price - b.price;
      if (sortKey === "lisPrice") return a.lisPrice - b.lisPrice;
      if (sortKey === "pricePercentOfSteam") return (a.pricePercentOfSteam ?? -1) - (b.pricePercentOfSteam ?? -1);
      if (sortKey === "accounts") return a.accountCount - b.accountCount;
      if (sortKey === "lisTotal") return a.lisTotal - b.lisTotal;
      return a.total - b.total;
    });
    if (sortDirection === "desc") {
      prepared.reverse();
    }
    return prepared;
  }, [items, sortDirection, sortKey]);

  const topSellItems = useMemo(() => {
    const priceOf = (item: ItemRow) => (provider === "lis" ? item.lisPrice : item.steamPrice);
    const payoutOf = (item: ItemRow) => (provider === "lis" ? item.lisTotal : item.total);

    const candidates = [...items]
      .filter((item) => priceOf(item) > 0)
      .sort((a, b) => payoutOf(b) - payoutOf(a))
      .slice(0, 5);

    candidates.sort((a, b) => {
      if (recommendationSortKey === "name") return a.name.localeCompare(b.name);
      if (recommendationSortKey === "amount") return a.amount - b.amount;
      if (recommendationSortKey === "price") return priceOf(a) - priceOf(b);
      if (recommendationSortKey === "pricePercentOfSteam") {
        return (a.pricePercentOfSteam ?? -1) - (b.pricePercentOfSteam ?? -1);
      }
      if (recommendationSortKey === "steamTotal") return a.total - b.total;
      return payoutOf(a) - payoutOf(b);
    });

    if (recommendationSortDirection === "desc") {
      candidates.reverse();
    }
    return candidates;
  }, [items, provider, recommendationSortDirection, recommendationSortKey]);

  const chooseProvider = (next: Provider) => {
    setProvider(next);
    setRecommendationSortKey("payout");
    setRecommendationSortDirection("desc");
    try {
      localStorage.setItem("price-provider", next);
    } catch {
      // preference just won't persist
    }
  };

  const lisPricedItemsCount = useMemo(() => items.filter((item) => item.lisPrice > 0).length, [items]);

  const scanRows = useMemo(() => {
    return scopeHistory
      .map((point, index) => {
        const before = scopeHistory[index - 1];
        return { ...point, delta: before ? point.value - before.value : null };
      })
      .reverse()
      .slice(0, 30);
  }, [scopeHistory]);

  const formatSource = (item: ItemRow) => {
    if (item.lisPrice > 0) {
      return item.priceStale ? "LIS-SKINS (cached)" : "LIS-SKINS";
    }
    return item.priceSource || "Unknown";
  };

  const createAccount = async () => {
    const nickname = newNickname.trim();
    const id64 = newId64.trim();

    if (!nickname || !id64) {
      setSaveError("Fill nickname and SteamID64");
      return;
    }

    if (accounts.some((account) => account.id64 === id64)) {
      setSaveError("This SteamID64 is already added");
      return;
    }

    setSaveError("");
    setIsSaving(true);
    try {
      await persistAccounts([...accounts, { nickname, id64 }]);
      refreshAccountProfiles([id64]).catch(() => {
        // non-blocking profile fetch
      });
      await refreshStats();
      setSelectedAccountId(id64);
      setNewNickname("");
      setNewId64("");
      setIsModalOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Failed to save accounts");
    } finally {
      setIsSaving(false);
    }
  };

  const onSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "name" ? "asc" : "desc");
  };

  const onRecommendationSort = (key: RecommendationSortKey) => {
    if (recommendationSortKey === key) {
      setRecommendationSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setRecommendationSortKey(key);
    setRecommendationSortDirection(key === "name" ? "asc" : "desc");
  };

  const sortHeader = (
    label: string,
    key: string,
    activeKey: string,
    direction: SortDirection,
    onClick: () => void,
    numeric = true
  ) => (
    <th
      className={numeric ? "num" : undefined}
      aria-sort={activeKey === key ? (direction === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" className="sort" data-dir={activeKey === key ? direction : undefined} onClick={onClick}>
        {label}
      </button>
    </th>
  );

  const progressPercent =
    progress?.stage === "inventory"
      ? ((progress.completedAccounts || 0) / Math.max(progress.totalAccounts || 1, 1)) * 100
      : progress?.stage === "pricing"
        ? ((progress.processedItems || 0) / Math.max(progress.totalItems || 1, 1)) * 100
        : progress?.stage === "finished"
          ? 100
          : 0;

  const renderAccountRow = (id: string, title: string, row?: AccountStats) => {
    const isActive = selectedAccountId === id;
    const accountProfile = accountsById.get(id);
    const avatar = row?.avatar_url || accountProfile?.avatar_url || undefined;
    const queueOrder = scanOrderByAccountId[id];

    // Unscanned since launch: show the last saved value instead of $0.
    const saved = history.length ? pointValue(history[history.length - 1], id) : undefined;
    const liveValue = id === "all" ? summary.totalValue : row?.total_value_usd;
    const value = row?.ok || (id === "all" && hasLiveScan) ? liveValue : (saved ?? liveValue ?? 0);

    return (
      <li key={id}>
        <div
          className="account"
          data-active={isActive || undefined}
          onClick={() => setSelectedAccountId(id)}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setSelectedAccountId(id);
            }
          }}
        >
          {id === "all" ? (
            <span className="account-all" aria-hidden="true" />
          ) : (
            <Avatar radius={3} src={avatar} size={28}>
              {(title || "?").slice(0, 1).toUpperCase()}
            </Avatar>
          )}
          <span className="account-name">
            <span className="account-title">{title}</span>
            <span className="account-sub">
              {queueOrder
                ? queueOrder === 1
                  ? "scanning"
                  : `queued #${queueOrder}`
                : row?.steam_name || accountProfile?.steam_name || ""}
            </span>
          </span>
          <span className="account-end">
            <span className="account-value">{currency.format(value || 0)}</span>
            {id !== "all" ? (
              <button
                type="button"
                className="scan-link"
                disabled={activeScanTargetId === id}
                onClick={(event) => {
                  event.stopPropagation();
                  triggerCollection(id);
                }}
              >
                {activeScanTargetId === id ? "Scanning" : "Scan"}
              </button>
            ) : null}
          </span>
        </div>
      </li>
    );
  };

  return (
    <div className="shell">
      <aside className="rail">
        <h1 className="brand">Inventory</h1>
        <ul className="accounts">
          {renderAccountRow("all", "All accounts")}
          {accounts.map((account) => renderAccountRow(account.id64, account.nickname, statsById.get(account.id64)))}
        </ul>
        <div className="rail-actions">
          <button
            type="button"
            className="btn primary"
            disabled={isCollecting}
            onClick={() => triggerCollection(selectedAccountId)}
          >
            {isCollecting ? `Scanning ${activeScanTitle}...` : `Scan ${selectedAccountId === "all" ? "all accounts" : scopeTitle}`}
          </button>
          {selectedAccountId !== "all" ? (
            <button type="button" className="btn" disabled={isCollecting} onClick={() => triggerCollection("all")}>
              Scan all accounts
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={() => setIsModalOpen(true)}>
            Add account
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="progress" aria-hidden="true" data-active={isCollecting || undefined}>
          <span style={{ transform: `scaleX(${progressPercent / 100})` }} />
        </div>

        <header className="hero">
          <div className="hero-top">
            <h2>{scopeTitle}</h2>
            <p className="status">
              {isCollecting
                ? progress?.message || "Scanning"
                : lastScanAt
                  ? `Last scan ${dateTime.format(new Date(lastScanAt))}`
                  : "Not scanned yet"}
            </p>
          </div>
          <div className="hero-figure">
            <span className="big">{currency.format(headline.value)}</span>
            {headline.delta !== null ? (
              <span className="delta" data-tone={toneOf(headline.delta)}>
                {signedCurrency(headline.delta)}
                {headline.deltaPercent !== null ? ` (${signedPercent(headline.deltaPercent)})` : ""}
                <span className="delta-note"> since previous scan</span>
              </span>
            ) : (
              <span className="delta-note">First scan saved. Change shows up after the next one.</span>
            )}
          </div>
          <p className="facts">
            {headline.assets.toLocaleString()} items
            {lisPricedItemsCount ? ` · ${lisPricedItemsCount} of ${items.length} types priced on LIS-SKINS` : ""}
            {scopeHistory.length ? ` · ${scopeHistory.length} scans saved` : ""}
          </p>

          {progress?.errors?.length ? (
            <ul className="errors">
              {progress.errors.map((error, index) => (
                <li key={`${error}-${index}`}>{error}</li>
              ))}
            </ul>
          ) : null}
        </header>

        <section className="block" aria-labelledby="history-title">
          <div className="block-head">
            <h3 id="history-title">Value over time</h3>
            <div className="seg" role="group" aria-label="Chart range">
              {RANGES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  data-active={range === entry.id || undefined}
                  aria-pressed={range === entry.id}
                  onClick={() => setRange(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
          {visibleHistory.length >= 2 ? (
            <div className="chart">
              <HistoryChart points={visibleHistory} />
            </div>
          ) : (
            <p className="empty">
              {visibleHistory.length === 1
                ? "One scan saved. Run another to draw the line."
                : "No scans saved for this account yet. Every scan from now on is recorded here."}
            </p>
          )}
        </section>

        <section className="block" aria-labelledby="sell-title">
          <div className="block-head">
            <h3 id="sell-title">{provider === "lis" ? "Sell on LIS-SKINS" : "Top items by Steam price"}</h3>
            <div className="seg" role="group" aria-label="Price provider">
              {PROVIDERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  data-active={provider === entry.id || undefined}
                  aria-pressed={provider === entry.id}
                  onClick={() => chooseProvider(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
          <p className="block-note sell-note">
            {provider === "lis"
              ? "Top 5 by LIS-SKINS payout. Steam total is the same stack valued at Steam Market price."
              : "Top 5 by Steam Market value."}
          </p>
          {topSellItems.length ? (
            <table className="grid">
              <thead>
                <tr>
                  {sortHeader("Item", "name", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("name"), false)}
                  {sortHeader("Qty", "amount", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("amount"))}
                  {sortHeader(provider === "lis" ? "LIS price" : "Steam price", "price", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("price"))}
                  {provider === "lis"
                    ? sortHeader("vs Steam", "pricePercentOfSteam", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("pricePercentOfSteam"))
                    : null}
                  {provider === "lis"
                    ? sortHeader("Steam total", "steamTotal", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("steamTotal"))
                    : null}
                  {sortHeader(provider === "lis" ? "LIS payout" : "Steam total", "payout", recommendationSortKey, recommendationSortDirection, () => onRecommendationSort("payout"))}
                </tr>
              </thead>
              <tbody>
                {topSellItems.map((item) => (
                  <tr key={`recommendation-${item.name}`}>
                    <td>
                      <span className="cell-main">{item.name}</span>
                      <span className="cell-sub">
                        {provider === "lis" ? formatSource(item) : item.priceSource || "Steam Market"}
                        {provider === "lis" && item.marketCount !== null && item.marketCount !== undefined
                          ? ` · ${item.marketCount} listed`
                          : ""}
                      </span>
                    </td>
                    <td className="num">{item.amount}</td>
                    <td className="num">
                      {currency.format(provider === "lis" ? item.lisPrice : item.steamPrice)}
                      {provider === "lis" ? (
                        <span className="cell-sub">Steam {currency.format(item.steamPrice)}</span>
                      ) : null}
                    </td>
                    {provider === "lis" ? (
                      <td className="num">
                        {item.pricePercentOfSteam === null ? "-" : `${item.pricePercentOfSteam.toFixed(1)}%`}
                      </td>
                    ) : null}
                    {provider === "lis" ? <td className="num">{currency.format(item.total)}</td> : null}
                    <td className="num strong">{currency.format(provider === "lis" ? item.lisTotal : item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">Scan an account to pull prices and rank what to sell.</p>
          )}
        </section>

        <section className="block" aria-labelledby="items-title">
          <div className="block-head">
            <h3 id="items-title">Items</h3>
            <p className="block-note">{sortedItems.length ? `${sortedItems.length} types` : ""}</p>
          </div>
          {sortedItems.length ? (
            <div className="table-scroll">
              <table className="grid">
                <thead>
                  <tr>
                    {sortHeader("Item", "name", sortKey, sortDirection, () => onSort("name"), false)}
                    {sortHeader("Qty", "amount", sortKey, sortDirection, () => onSort("amount"))}
                    {sortHeader("Steam", "price", sortKey, sortDirection, () => onSort("price"))}
                    {sortHeader("LIS", "lisPrice", sortKey, sortDirection, () => onSort("lisPrice"))}
                    {sortHeader("LIS / Steam", "pricePercentOfSteam", sortKey, sortDirection, () => onSort("pricePercentOfSteam"))}
                    {sortHeader("Steam total", "total", sortKey, sortDirection, () => onSort("total"))}
                    {sortHeader("LIS total", "lisTotal", sortKey, sortDirection, () => onSort("lisTotal"))}
                    {selectedAccountId === "all"
                      ? sortHeader("Accounts", "accounts", sortKey, sortDirection, () => onSort("accounts"))
                      : null}
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((item: ItemRow) => (
                    <tr key={item.name}>
                      <td>
                        <span className="cell-main">{item.name}</span>
                        <span className="cell-sub" data-tone={item.lisPrice > 0 ? "gain" : undefined}>
                          {formatSource(item)}
                        </span>
                      </td>
                      <td className="num">{item.amount}</td>
                      <td className="num">{currency.format(item.price)}</td>
                      <td className="num">{item.lisPrice > 0 ? currency.format(item.lisPrice) : "-"}</td>
                      <td className="num">
                        {item.pricePercentOfSteam === null ? "-" : `${item.pricePercentOfSteam.toFixed(1)}%`}
                      </td>
                      <td className="num">{currency.format(item.total)}</td>
                      <td className="num">{item.lisTotal > 0 ? currency.format(item.lisTotal) : "-"}</td>
                      {selectedAccountId === "all" ? (
                        <td className="num">
                          {item.accountCount}
                          <span className="cell-sub">
                            {item.accounts.map((entry) => `${entry.nickname} x${entry.amount}`).join(", ")}
                          </span>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">No items yet. Run a scan.</p>
          )}
        </section>

        <section className="block" aria-labelledby="scans-title">
          <div className="block-head">
            <h3 id="scans-title">Scan history</h3>
            <p className="block-note">Latest {scanRows.length}</p>
          </div>
          {scanRows.length ? (
            <table className="grid">
              <thead>
                <tr>
                  <th>When</th>
                  <th className="num">Value</th>
                  <th className="num">Change</th>
                  {selectedAccountId === "all" ? <th className="num">Items</th> : null}
                </tr>
              </thead>
              <tbody>
                {scanRows.map((row) => (
                  <tr key={row.ts}>
                    <td>{dateTime.format(new Date(row.ts))}</td>
                    <td className="num">{currency.format(row.value)}</td>
                    <td className="num" data-tone={row.delta === null ? undefined : toneOf(row.delta)}>
                      {row.delta === null ? "-" : signedCurrency(row.delta)}
                    </td>
                    {selectedAccountId === "all" ? <td className="num">{row.items.toLocaleString()}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">History starts with your next scan.</p>
          )}
        </section>
      </main>

      <Modal opened={isModalOpen} onClose={() => setIsModalOpen(false)} title="Add account" centered>
        <Stack>
          <TextInput
            label="Nickname"
            placeholder="main account"
            value={newNickname}
            onChange={(event) => setNewNickname(event.currentTarget.value)}
          />
          <TextInput
            label="SteamID64"
            placeholder="7656119..."
            value={newId64}
            onChange={(event) => setNewId64(event.currentTarget.value)}
          />
          {saveError ? <Text color="red">{saveError}</Text> : null}
          <button type="button" className="btn primary" onClick={createAccount} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save"}
          </button>
        </Stack>
      </Modal>
    </div>
  );
};

export default App;
