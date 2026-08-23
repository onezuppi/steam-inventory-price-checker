import { Table, Text } from "@mantine/core";
import React from "react";
import type { AccountStats } from "../types/models";

interface StatsTableProps {
  rows: AccountStats[];
}

const StatsTable: React.FC<StatsTableProps> = ({ rows }) => {
  return (
    <Table striped highlightOnHover verticalSpacing="sm">
      <thead>
        <tr>
          <th>Nickname</th>
          <th>Value (USD)</th>
          <th>Assets</th>
          <th>Unique types</th>
          <th>Missing prices</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id64}>
            <td>{row.nickname}</td>
            <td>
              <Text weight={600}>${row.total_value_usd.toLocaleString()}</Text>
            </td>
            <td>{row.assets_count}</td>
            <td>{row.item_types}</td>
            <td>{row.missing_prices}</td>
            <td>
              <Text color={row.ok ? "teal" : "orange"}>{row.ok ? "OK" : "Error"}</Text>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
};

export default StatsTable;
