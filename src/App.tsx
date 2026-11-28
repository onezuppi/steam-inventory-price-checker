import { useMemo, useState } from "react";
import AccountRail from "./components/AccountRail";
import AddAccountModal from "./components/AddAccountModal";
import EditAccountModal from "./components/EditAccountModal";
import Hero from "./components/Hero";
import HistorySection from "./components/HistorySection";
import ItemsSection from "./components/ItemsSection";
import ScanHistorySection from "./components/ScanHistorySection";
import SellSection from "./components/SellSection";
import { useAppData } from "./hooks/useAppData";
import { useProfileRefresh } from "./hooks/useProfileRefresh";
import { useProvider } from "./hooks/useProvider";
import { useScanQueue } from "./hooks/useScanQueue";
import { breakdownNotes } from "./lib/breakdown";
import { buildHeadline, lastScanAt } from "./lib/headline";
import { emptyHistoryText, scopeHistory } from "./lib/historyView";
import { itemsOf } from "./lib/itemSort";
import { headerMessages } from "./lib/messages";
import { progressPercent } from "./lib/progressPercent";
import { valuationNotes } from "./lib/valuation";

const App = () => {
  const { data, refresh } = useAppData();
  const scan = useScanQueue(refresh);
  const { accounts, stats, withoutBreakdown } = data.snapshot;
  const { rows, summary } = stats;
  useProfileRefresh(accounts, refresh);
  const [provider, chooseProvider] = useProvider();
  const [selectedId, setSelectedId] = useState("all");
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const items = useMemo(() => data.snapshot.items[selectedId] ?? [], [data.snapshot, selectedId]);

  const isAll = selectedId === "all";
  const listedIds = useMemo(() => accounts.map((account) => account.id64), [accounts]);
  const points = useMemo(
    () => scopeHistory(data.history, selectedId, provider, listedIds),
    [data.history, selectedId, provider, listedIds],
  );
  const scopeRows = isAll ? rows : rows.filter((row) => row.id64 === selectedId);
  const gaps = breakdownNotes(withoutBreakdown[provider], scopeRows);
  const scopeTitle = isAll
    ? "All accounts"
    : (accounts.find((account) => account.id64 === selectedId)?.nickname ?? selectedId);
  const shownItems = useMemo(() => itemsOf(items, provider), [items, provider]);
  const lisItems = itemsOf(items, "lis");
  const lisPriced = lisItems.filter((item) => item.lisPrice > 0).length;
  const emptyText = emptyHistoryText(provider, data.history.length > 0, isAll);

  const onAdded = async (id64: string) => {
    await refresh();
    setSelectedId(id64);
  };
  const onAccountChanged = async (previousId: string, id64: string | null) => {
    // A scan of an account that is gone would only waste requests.
    if (id64 !== previousId) {
      scan.cancelTarget(previousId);
    }
    await refresh();
    setSelectedId(id64 ?? "all");
  };

  return (
    <div className="shell">
      <AccountRail
        accounts={accounts}
        rows={rows}
        provider={provider}
        selectedId={selectedId}
        scopeTitle={scopeTitle}
        scan={scan}
        onSelect={setSelectedId}
        onAddAccount={() => setIsAdding(true)}
        onEditAccount={() => setEditingId(selectedId)}
      />

      <main className="main">
        <div className="progress" aria-hidden="true" data-active={scan.isCollecting || undefined}>
          <span style={{ transform: `scaleX(${progressPercent(scan.progress) / 100})` }} />
        </div>

        <Hero
          title={scopeTitle}
          status={{
            scanningMessage: scan.isCollecting ? scan.progress?.message || "Scanning" : null,
            lastScanAt: lastScanAt(isAll, scopeRows, summary.lastUpdated),
          }}
          provider={provider}
          headline={buildHeadline({
            isAll,
            rows: scopeRows,
            totalItems: summary.totalItems,
            points,
            provider,
          })}
          savedScans={points.length}
          itemTypes={{ total: lisItems.length, pricedOnLis: lisPriced }}
          notes={[...valuationNotes(scopeRows, provider, lisItems.length - lisPriced), ...gaps]}
          messages={headerMessages({
            notices: data.notices,
            loadError: data.loadError,
            scanError: scan.startError,
            progressErrors: scan.progress?.errors ?? [],
            rows,
            scope: selectedId,
          })}
        />

        <HistorySection points={points} emptyText={emptyText.chart} />
        <SellSection items={items} provider={provider} onChooseProvider={chooseProvider} />
        <ItemsSection
          key={provider}
          items={shownItems}
          provider={provider}
          showAccounts={isAll}
          emptyText={gaps[0] ?? "No items yet. Run a scan."}
        />
        <ScanHistorySection points={points} showItems={isAll} emptyText={emptyText.table} />
      </main>

      <AddAccountModal opened={isAdding} onClose={() => setIsAdding(false)} onAdded={onAdded} />
      <EditAccountModal
        account={accounts.find((account) => account.id64 === editingId) ?? null}
        onClose={() => setEditingId(null)}
        onChanged={onAccountChanged}
      />
    </div>
  );
};

export default App;
