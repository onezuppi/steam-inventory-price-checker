import { useMemo, useState } from "react";
import { comparable, Range, RANGES, ScopePoint, visibleHistory } from "../lib/historyView";
import HistoryChart from "./HistoryChart";
import SegmentedControl from "./SegmentedControl";

interface HistorySectionProps {
  points: ScopePoint[];
  emptyText: string;
}

const HistorySection = ({ points, emptyText }: HistorySectionProps) => {
  const [range, setRange] = useState<Range>("all");
  const visible = useMemo(() => visibleHistory(points, range, Date.now()), [points, range]);

  return (
    <section className="block" aria-labelledby="history-title">
      <div className="block-head">
        <h3 id="history-title">Value over time</h3>
        <SegmentedControl label="Chart range" options={RANGES} value={range} onChange={setRange} />
      </div>
      {visible.some((point, index) => index > 0 && !comparable(visible[index - 1], point)) ? (
        <p className="block-note">
          Points are joined only when they cover the same accounts. Dashed: earlier version, completeness unknown.
        </p>
      ) : null}
      {visible.length >= 2 ? (
        <div className="chart">
          <HistoryChart points={visible} />
        </div>
      ) : (
        <p className="empty">
          {visible.length === 1 ? "One scan saved. Run another to draw the line." : emptyText}
        </p>
      )}
    </section>
  );
};

export default HistorySection;
