import { priceLines } from "../domain/lines";
import type { InventorySnapshot, SteamQuote } from "../domain/results";
import { isFiniteNumber, isRecord } from "./decode";

const isSnapshot = (value: unknown): value is InventorySnapshot =>
  isRecord(value) && isRecord(value.name_counts) && Object.values(value.name_counts).every(isFiniteNumber);

const mapEntries = (value: unknown, change: (entry: unknown) => unknown) =>
  isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, change(entry)])) : {};

/**
 * Earlier results stored inventories and one shared price book. The item lines are rebuilt from
 * those, but they need not add up to the saved value, so the value is marked as unverified.
 * A LIS-SKINS value from that format cannot be verified either and is left to the next scan.
 */
export const legacyResults = (raw: Record<string, unknown>) => {
  const book = (isRecord(raw.steamPrices) ? raw.steamPrices : {}) as Record<string, SteamQuote>;
  return {
    rows: mapEntries(raw.rows, (row) =>
      isRecord(row)
        ? { complete: true, pending_types: 0, ...row, lis: null, lis_stale: false, stale_since: null, legacy: true }
        : row,
    ),
    valuations: mapEntries(raw.inventories, (snapshot) =>
      isSnapshot(snapshot) ? { steam: priceLines(snapshot, book), lis: {} } : null,
    ),
  };
};
