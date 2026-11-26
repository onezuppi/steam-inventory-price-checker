import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";
import type { ScopePoint } from "../lib/historyView";
import { chartData, chartOptions } from "./historyChartOptions";

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Filler);

const HistoryChart = ({ points }: { points: ScopePoint[] }) => (
  <Line options={chartOptions(points)} data={chartData(points)} />
);

export default HistoryChart;
