import type { ReactNode } from "react";
import type { ItemRow } from "../../shared/types";
import { percentOfSteam, priceOrDash } from "../lib/format";
import { holdersOf, itemAmount, itemColumns, ItemSortKey, Provider, sourceLabel, unitPrice } from "../lib/itemSort";

const Price = ({ value, varies }: { value: number; varies: boolean }) => (
  <>
    {priceOrDash(value)}
    {varies ? <span className="cell-sub">differs by account</span> : null}
  </>
);

const cell = (item: ItemRow, key: ItemSortKey, provider: Provider): ReactNode => {
  const cells: Record<Exclude<ItemSortKey, "name" | "accounts">, ReactNode> = {
    amount: itemAmount(item, provider),
    price: <Price value={item.steamPrice} varies={item.priceVaries} />,
    lisPrice: <Price value={item.lisPrice} varies={item.lisPriceVaries} />,
    pricePercentOfSteam: percentOfSteam(item.pricePercentOfSteam),
    total: priceOrDash(item.total),
    lisTotal: priceOrDash(item.lisTotal),
  };
  return cells[key as keyof typeof cells];
};

interface ItemsRowProps {
  item: ItemRow;
  provider: Provider;
  showAccounts: boolean;
}

const ItemsRow = ({ item, provider, showAccounts }: ItemsRowProps) => {
  const leadingTotal = provider === "lis" ? "lisTotal" : "total";
  return (
    <tr>
      <td>
        <span className="cell-main">{item.name}</span>
        <span className="cell-sub" data-tone={unitPrice(item, provider) > 0 ? "gain" : undefined}>
          {sourceLabel(item, provider)}
        </span>
      </td>
      {itemColumns(provider)
        .slice(1)
        .map(({ key }) => (
          <td key={key} className={key === leadingTotal ? "num strong" : "num"}>
            {cell(item, key, provider)}
          </td>
        ))}
      {showAccounts ? (
        <td className="num">
          {holdersOf(item, provider).length}
          <span className="cell-sub">
            {holdersOf(item, provider)
              .map((entry) => `${entry.nickname} x${provider === "lis" ? entry.lisAmount : entry.steamAmount}`)
              .join(", ")}
          </span>
        </td>
      ) : null}
    </tr>
  );
};

export default ItemsRow;
