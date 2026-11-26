import type { ChartData, ChartOptions } from "chart.js";
import { currency, dateTime, shortDate } from "../lib/format";
import { comparable, ScopePoint } from "../lib/historyView";

const INK = "#ebe7dc";
const DIM = "#8f8a7d";
const LINE = "#2b2924";

export const chartOptions = (points: ScopePoint[]): ChartOptions<"line"> => ({
  maintainAspectRatio: false,
  animation: { duration: 400 },
  interaction: { mode: "index", intersect: false },
  layout: { padding: { top: 8, right: 4 } },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "#1b1a17",
      borderColor: LINE,
      borderWidth: 1,
      titleColor: DIM,
      bodyColor: INK,
      displayColors: false,
      padding: 10,
      callbacks: {
        title: (items) => dateTime.format(new Date(points[items[0].dataIndex].ts)),
        label: (item) => currency.format(item.parsed.y ?? 0),
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { color: LINE },
      ticks: { color: DIM, maxTicksLimit: 7, maxRotation: 0 },
    },
    y: {
      grid: { color: LINE },
      border: { display: false },
      ticks: { color: DIM, maxTicksLimit: 4, callback: (value) => `$${Number(value).toLocaleString("en-US")}` },
    },
  },
});

interface Segment {
  p0DataIndex: number;
  p1DataIndex: number;
}

/**
 * A line claims that two values can be compared. Between unverified points of the same
 * accounts it is dashed; where the covered accounts differ there is no line.
 */
export const segmentStyle = (points: ScopePoint[]) => {
  const kind = ({ p0DataIndex, p1DataIndex }: Segment) => {
    const [from, to] = [points[p0DataIndex], points[p1DataIndex]];
    if (comparable(from, to)) {
      return "solid";
    }
    return from.legacy && to.legacy && from.coverage === to.coverage ? "dashed" : "gap";
  };
  return {
    borderColor: (segment: Segment) => (kind(segment) === "gap" ? "transparent" : undefined),
    borderDash: (segment: Segment) => (kind(segment) === "dashed" ? [4, 4] : undefined),
    backgroundColor: (segment: Segment) => (kind(segment) === "solid" ? undefined : "transparent"),
  };
};

export const chartData = (points: ScopePoint[]): ChartData<"line"> => ({
  labels: points.map((point) => shortDate.format(new Date(point.ts))),
  datasets: [
    {
      data: points.map((point) => point.value),
      borderColor: INK,
      borderWidth: 1.5,
      pointRadius: points.length > 40 ? 0 : 3,
      pointHoverRadius: 4,
      pointBackgroundColor: "#141311",
      pointBorderColor: INK,
      pointBorderWidth: 1.5,
      segment: segmentStyle(points),
      tension: 0,
      fill: true,
      backgroundColor: "rgba(235, 231, 220, 0.05)",
    },
  ],
});
