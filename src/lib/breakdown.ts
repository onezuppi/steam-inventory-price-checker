import type { AccountStats } from "../../shared/types";

/** Says why items are absent from the tables although the totals include their value. */
export const breakdownNotes = (missingIds: string[], rows: AccountStats[]): string[] => {
  const names = rows.filter((row) => missingIds.includes(row.id64)).map((row) => row.nickname);
  return names.length
    ? [
        `No item breakdown for ${names.join(", ")}: the value comes from an earlier version, which kept no ` +
          "matching item list. Scan again to see the items.",
      ]
    : [];
};
