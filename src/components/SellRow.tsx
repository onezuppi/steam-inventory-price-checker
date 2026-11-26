import type { ItemRow } from "../../shared/types";
import { percentOfSteam, priceOrDash } from "../lib/format";
import { itemAmount, payout, Provider, sourceLabel, unitPrice } from "../lib/itemSort";

const SellRow = ({ item, provider }: { item: ItemRow; provider: Provider }) => {
  const isLis = provider === "lis";
  const source = sourceLabel(item, provider);
  const listed = isLis && item.marketCount !== null ? ` · ${item.marketCount} listed` : "";
  return (
    <tr>
      <td>
        <span className="cell-main">{item.name}</span>
        <span className="cell-sub">
          {source}
          {listed}
        </span>
      </td>
      <td className="num">{itemAmount(item, provider)}</td>
      <td className="num">
        {priceOrDash(unitPrice(item, provider))}
        {isLis ? <span className="cell-sub">Steam {priceOrDash(item.steamPrice)}</span> : null}
      </td>
      {isLis ? <td className="num">{percentOfSteam(item.pricePercentOfSteam)}</td> : null}
      {isLis ? <td className="num">{priceOrDash(item.total)}</td> : null}
      <td className="num strong">{priceOrDash(payout(item, provider))}</td>
    </tr>
  );
};

export default SellRow;
