import type { AccountStats, LisValue } from "../../shared/types";
import type { AccountValuation, PricedLine } from "../domain/results";
import { isDateText, isFiniteNumber, isRecord } from "./decode";

const isText = (value: unknown): value is string => typeof value === "string";
const isDateOrNull = (value: unknown) => value === null || isDateText(value);

const isLisValue = (value: unknown): value is LisValue =>
  isRecord(value) &&
  isFiniteNumber(value.total) &&
  isDateText(value.scanned_at) &&
  isDateOrNull(value.stale_since) &&
  isFiniteNumber(value.unlisted_types) &&
  typeof value.complete === "boolean";

export const isRow = (value: unknown): value is AccountStats =>
  isRecord(value) &&
  [value.id64, value.nickname, value.steam_name, value.avatar_url].every(isText) &&
  (value.error === null || isText(value.error)) &&
  [value.scanned_at, value.stale_since].every(isDateOrNull) &&
  (value.approx_since === undefined || isDateOrNull(value.approx_since)) &&
  (value.superseded === undefined || typeof value.superseded === "boolean") &&
  [value.ok, value.complete, value.lis_stale, value.legacy].every((flag) => typeof flag === "boolean") &&
  [
    value.total_value_usd,
    value.previous_total_value_usd,
    value.change_percent,
    value.item_types,
    value.missing_prices,
    value.pending_types,
  ].every(isFiniteNumber) &&
  (value.assets_count === null || isFiniteNumber(value.assets_count)) &&
  (value.lis === null || isLisValue(value.lis));

const isLine = (value: unknown): value is PricedLine =>
  isRecord(value) &&
  isFiniteNumber(value.amount) &&
  isFiniteNumber(value.price) &&
  isDateOrNull(value.pricedAt) &&
  typeof value.stale === "boolean";

const areLines = (value: unknown): boolean => isRecord(value) && Object.values(value).every(isLine);

export const isValuation = (value: unknown): value is AccountValuation =>
  isRecord(value) && areLines(value.steam) && areLines(value.lis);
