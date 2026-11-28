import { useMemo } from "react";
import type { ItemRow } from "../../shared/types";
import { useSort } from "../hooks/useSort";
import { itemColumns, itemDefaultSort, ItemSortKey, Provider, sortItems } from "../lib/itemSort";
import ItemsRow from "./ItemsRow";
import SortHeader from "./SortHeader";

interface ItemsSectionProps {
  items: ItemRow[];
  /** The parent remounts this section when it changes, which restores the default order. */
  provider: Provider;
  showAccounts: boolean;
  emptyText: string;
}

const ItemsSection = ({ items, provider, showAccounts, emptyText }: ItemsSectionProps) => {
  const { sort, toggle } = useSort<ItemSortKey>(itemDefaultSort(provider));
  const sorted = useMemo(() => sortItems(items, sort, provider), [items, sort, provider]);
  const columns = [
    ...itemColumns(provider),
    ...(showAccounts ? [{ key: "accounts" as const, label: "Accounts" }] : []),
  ];

  return (
    <section className="block" aria-labelledby="items-title">
      <div className="block-head">
        <h3 id="items-title">Items</h3>
        <p className="block-note">{sorted.length ? `${sorted.length} types` : ""}</p>
      </div>
      {sorted.length ? (
        <div className="table-scroll">
          <table className="grid">
            <thead>
              <tr>
                {columns.map(({ key, label }) => (
                  <SortHeader
                    key={key}
                    label={label}
                    column={key}
                    sort={sort}
                    onSort={toggle}
                    numeric={key !== "name"}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => (
                <ItemsRow key={item.name} item={item} provider={provider} showAccounts={showAccounts} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">{emptyText}</p>
      )}
    </section>
  );
};

export default ItemsSection;
