import { linesTotal, priceLines } from "../domain/lines";
import type { InventorySnapshot, SteamQuote, ValuationLines } from "../domain/results";
import { isFiniteNumber, isRecord } from "./decode";

const isSnapshot = (value: unknown): value is InventorySnapshot =>
  isRecord(value) && isRecord(value.name_counts) && Object.values(value.name_counts).every(isFiniteNumber);

const mapEntries = (value: unknown, change: (entry: unknown) => unknown) =>
  isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, change(entry)])) : {};

const addsUpTo = (lines: ValuationLines, row: unknown) =>
  isRecord(row) && isFiniteNumber(row.total_value_usd) && Math.abs(linesTotal(lines) - row.total_value_usd) < 0.005;

/**
 * Earlier results stored inventories and one shared price book, which a later scan of another
 * account could change. Item lines rebuilt from those are kept only if they add up to the saved
 * value. The value itself is marked as unverified.
 * A LIS-SKINS value from that format cannot be verified either and is left to the next scan.
 */
export const legacyResults = (raw: Record<string, unknown>) => {
  const book = (isRecord(raw.steamPrices) ? raw.steamPrices : {}) as Record<string, SteamQuote>;
  const rows = isRecord(raw.rows) ? raw.rows : {};
  const inventories = Object.entries(isRecord(raw.inventories) ? raw.inventories : {});
  const rebuilt = inventories.flatMap(([id64, snapshot]): [string, ValuationLines | null | object][] => {
    if (!isSnapshot(snapshot)) {
      return [[id64, null]];
    }
    const lines = priceLines(snapshot, book);
    return addsUpTo(lines, rows[id64]) ? [[id64, { steam: lines, lis: {} }]] : [];
  });
  return {
    rows: mapEntries(raw.rows, (row) =>
      isRecord(row)
        ? { complete: true, pending_types: 0, ...row, lis: null, lis_stale: false, stale_since: null, legacy: true }
        : row,
    ),
    valuations: Object.fromEntries(rebuilt),
  };
};
