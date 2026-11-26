import { useMemo } from "react";
import type { ItemRow } from "../../shared/types";
import { useSort } from "../hooks/useSort";
import { Provider, SellSortKey, Sort, topSellItems } from "../lib/itemSort";
import SegmentedControl from "./SegmentedControl";
import SellRow from "./SellRow";
import SortHeader from "./SortHeader";

const PROVIDERS: { id: Provider; label: string }[] = [
  { id: "lis", label: "LIS-SKINS" },
  { id: "steam", label: "Steam" },
];

const DEFAULT_SORT: Sort<SellSortKey> = { key: "payout", direction: "desc" };

interface SellSectionProps {
  items: ItemRow[];
  /** The app-wide price provider: every total on screen follows it. */
  provider: Provider;
  onChooseProvider: (provider: Provider) => void;
}

const SellSection = ({ items, provider, onChooseProvider }: SellSectionProps) => {
  const { sort, toggle, setSort } = useSort<SellSortKey>(DEFAULT_SORT);
  const top = useMemo(() => topSellItems(items, provider, sort), [items, provider, sort]);
  const isLis = provider === "lis";
  const header = (column: SellSortKey, label: string, numeric = true) => (
    <SortHeader label={label} column={column} sort={sort} onSort={toggle} numeric={numeric} />
  );
  const onProviderChange = (next: Provider) => {
    onChooseProvider(next);
    setSort(DEFAULT_SORT);
  };

  return (
    <section className="block" aria-labelledby="sell-title">
      <div className="block-head">
        <h3 id="sell-title">{isLis ? "Sell on LIS-SKINS" : "Top items by Steam price"}</h3>
        <SegmentedControl label="Price provider" options={PROVIDERS} value={provider} onChange={onProviderChange} />
      </div>
      <p className="block-note sell-note">
        {isLis
          ? "Top 5 by LIS-SKINS payout. Steam total is the same stack valued at Steam Market price."
          : "Top 5 by Steam Market value."}
      </p>
      {top.length ? (
        <table className="grid">
          <thead>
            <tr>
              {header("name", "Item", false)}
              {header("amount", "Qty")}
              {header("price", isLis ? "LIS price" : "Steam price")}
              {isLis ? header("pricePercentOfSteam", "vs Steam") : null}
              {isLis ? header("steamTotal", "Steam total") : null}
              {header("payout", isLis ? "LIS payout" : "Steam total")}
            </tr>
          </thead>
          <tbody>
            {top.map((item) => (
              <SellRow key={item.name} item={item} provider={provider} />
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">Scan an account to pull prices and rank what to sell.</p>
      )}
    </section>
  );
};

export default SellSection;
