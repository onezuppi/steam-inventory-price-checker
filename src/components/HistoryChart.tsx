import React from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Filler);

export interface HistoryPoint {
  ts: string;
  value: number;
}

const INK = "#ebe7dc";
const DIM = "#8f8a7d";
const LINE = "#2b2924";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

const HistoryChart: React.FC<{ points: HistoryPoint[] }> = ({ points }) => (
  <Line
    options={{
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
            title: (items) => dateTimeFmt.format(new Date(points[items[0].dataIndex].ts)),
            label: (item) => usd.format(item.parsed.y ?? 0),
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
          ticks: { color: DIM, maxTicksLimit: 4, callback: (v) => `$${Number(v).toLocaleString("en-US")}` },
        },
      },
    }}
    data={{
      labels: points.map((point) => dateFmt.format(new Date(point.ts))),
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
          tension: 0,
          fill: true,
          backgroundColor: "rgba(235, 231, 220, 0.05)",
        },
      ],
    }}
  />
);

export default HistoryChart;
