import { Group, NumberInput, Select, TextInput } from "@mantine/core";
import React from "react";
import { Filters } from "../hooks/useCollection";

interface FilterControlsProps {
  filters: Filters;
  update: (next: Filters) => void;
}

const FilterControls: React.FC<FilterControlsProps> = ({ filters, update }) => {
  return (
    <Group spacing="md" grow>
      <Select
        label="Status"
        value={filters.status}
        data={[
          { value: "all", label: "All accounts" },
          { value: "ok", label: "OK only" },
          { value: "error", label: "Errors only" },
        ]}
        onChange={(value) => update({ ...filters, status: (value as Filters["status"]) ?? "all" })}
      />
      <NumberInput
        label="Min USD value"
        value={filters.minValue}
        onChange={(value) => update({ ...filters, minValue: typeof value === "number" ? value : 0 })}
        min={0}
      />
      <TextInput
        label="Nickname search"
        value={filters.search}
        onChange={(event) => update({ ...filters, search: event.target.value })}
      />
    </Group>
  );
};

export default FilterControls;
