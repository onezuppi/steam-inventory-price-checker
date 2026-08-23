import { Table, Text } from "@mantine/core";
import React from "react";
import type { ItemRow } from "../types/models";

interface ItemsTableProps {
  items: ItemRow[];
}

const ItemsTable: React.FC<ItemsTableProps> = ({ items }) => {
  return (
    <>
      {items.length === 0 ? (
        <Text color="dimmed">No data available for the selected account yet.</Text>
      ) : (
        <Table striped highlightOnHover verticalSpacing="sm">
          <thead>
            <tr>
              <th>Item</th>
              <th>Amount</th>
              <th>Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={`${item.name}-${item.amount}`}>
                <td>{item.name}</td>
                <td>{item.amount}</td>
                <td>${item.price.toFixed(2)}</td>
                <td>${item.total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
};

export default ItemsTable;
