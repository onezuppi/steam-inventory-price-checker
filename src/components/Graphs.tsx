import React from "react";
import { Bar, Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from "chart.js";
import type { AccountStats } from "../types/models";

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);

interface GraphsProps {
  rows: AccountStats[];
}

const Graphs: React.FC<GraphsProps> = ({ rows }) => {
  const labels = rows.map((row) => row.nickname);
  const valueData = rows.map((row) => row.total_value_usd);
  const missing = rows.map((row) => row.missing_prices);

  return (
    <>
      <Bar
        options={{
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { callback: (value) => `$${value}` },
            },
          },
        }}
        data={{
          labels,
          datasets: [
            {
              label: "Total value (USD)",
              data: valueData,
              backgroundColor: "rgba(88, 178, 246, 0.8)",
            },
          ],
        }}
      />
      <Line
        style={{ marginTop: 24 }}
        options={{
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: {
              beginAtZero: true,
            },
          },
        }}
        data={{
          labels,
          datasets: [
            {
              label: "Missing prices",
              data: missing,
              borderColor: "rgba(255, 182, 64, 0.9)",
              backgroundColor: "rgba(255, 182, 64, 0.2)",
              fill: true,
              tension: 0.4,
            },
          ],
        }}
      />
    </>
  );
};

export default Graphs;
