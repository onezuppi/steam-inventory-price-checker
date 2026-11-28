import { currency, dateTime, signedCurrency, toneOf } from "../lib/format";
import { ScopePoint, scanRows } from "../lib/historyView";

const coverageNote = (point: ScopePoint): string => {
  if (point.legacy) {
    return "earlier version, completeness unknown";
  }
  const covers = point.covered < point.listed ? `covers ${point.covered} of ${point.listed} accounts` : "";
  const approximate = point.approxSince
    ? `approximate, price from ${dateTime.format(new Date(point.approxSince))}`
    : "";
  return [covers, approximate].filter(Boolean).join(", ");
};

interface ScanHistorySectionProps {
  points: ScopePoint[];
  showItems: boolean;
  emptyText: string;
}

const ScanHistorySection = ({ points, showItems, emptyText }: ScanHistorySectionProps) => {
  const rows = scanRows(points);
  return (
    <section className="block" aria-labelledby="scans-title">
      <div className="block-head">
        <h3 id="scans-title">Scan history</h3>
        <p className="block-note">Latest {rows.length}</p>
      </div>
      {rows.length ? (
        <table className="grid">
          <thead>
            <tr>
              <th>When</th>
              <th className="num">Value</th>
              <th className="num">Change</th>
              {showItems ? <th className="num">Items</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              // Two scans may carry one clock time.
              <tr key={`${row.ts}-${index}`}>
                <td>
                  {dateTime.format(new Date(row.ts))}
                  {coverageNote(row) ? <span className="cell-sub">{coverageNote(row)}</span> : null}
                </td>
                <td className="num">{currency.format(row.value)}</td>
                <td className="num" data-tone={row.delta === null ? undefined : toneOf(row.delta)}>
                  {row.delta === null ? "-" : signedCurrency(row.delta)}
                </td>
                {showItems ? <td className="num">{row.items.toLocaleString()}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">{emptyText}</p>
      )}
    </section>
  );
};

export default ScanHistorySection;
