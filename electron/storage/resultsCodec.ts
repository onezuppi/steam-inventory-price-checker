import type { AccountStats, HistoryEntry } from "../../shared/types";
import type { LisQuote, ScanResults, SteamQuote } from "../domain/results";
import { Decoded, decodeMap, isDateText, isFiniteNumber, isRecord } from "./decode";
import { decodeHistory } from "./historyStore";
import { legacyResults } from "./resultsUpgrade";
import { isRow, isValuation } from "./resultsGuards";

const isText = (value: unknown): value is string => typeof value === "string";
const isDateOrNull = (value: unknown) => value === null || isDateText(value);

const isSteamQuote = (value: unknown): value is SteamQuote =>
  isRecord(value) && isFiniteNumber(value.price) && isDateOrNull(value.updatedAt) && typeof value.stale === "boolean";

const isLisQuote = (value: unknown): value is LisQuote =>
  isRecord(value) &&
  isFiniteNumber(value.price) &&
  isDateText(value.updatedAt) &&
  typeof value.stale === "boolean" &&
  isText(value.url) &&
  (value.count === null || isFiniteNumber(value.count));

/** Drops the two fields that are written only for version 0.2.0. */
const withoutUnusedFields = (rows: Record<string, AccountStats>) =>
  Object.fromEntries(
    Object.entries(rows).map(([id64, row]) => {
      const { previous_total_value_usd, change_percent, ...used } = row as AccountStats & Record<string, unknown>;
      return [id64, used as AccountStats];
    }),
  );

const decodeUnrecorded = (raw: unknown): Decoded<HistoryEntry[]> => decodeHistory(raw ?? []);

export const decodeResults = (raw: unknown): Decoded<ScanResults> => {
  if (!isRecord(raw) || raw.version !== 1 || !(raw.lastUpdated === "" || isDateText(raw.lastUpdated))) {
    throw new Error("unknown saved results format");
  }
  // Results saved before values kept their own item lines.
  const older = raw.valuations === undefined;
  const source = older ? legacyResults(raw) : raw;
  const rows = decodeMap(source.rows, isRow);
  const valuations = decodeMap(source.valuations, isValuation);
  const steamPrices = decodeMap(raw.steamPrices, isSteamQuote);
  const lisPrices = decodeMap(raw.lisPrices, isLisQuote);
  const unrecorded = decodeUnrecorded(raw.unrecorded);
  return {
    value: {
      version: 1,
      lastUpdated: raw.lastUpdated as string,
      rows: withoutUnusedFields(rows.value),
      valuations: valuations.value,
      unrecorded: unrecorded.value,
      steamPrices: steamPrices.value,
      lisPrices: lisPrices.value,
    },
    lossy: [rows, valuations, steamPrices, lisPrices, unrecorded].some((part) => part.lossy),
    upgrade: older,
  };
};
