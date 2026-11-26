import type { AccountStats } from "../../shared/types";

/**
 * A complete observation, priced currently, produced by this version and not contradicted by a
 * later attempt that failed. A new value is compared only with such a one. Anything else is null.
 */
export const confirmedSteam = (row: AccountStats): number | null =>
  row.scanned_at !== null && row.ok && row.complete && !row.stale_since && !row.legacy
    ? row.total_value_usd
    : null;

export const confirmedLis = (row: AccountStats): number | null =>
  row.lis?.complete && !row.lis.stale_since && !row.lis_stale ? row.lis.total : null;

/** How long an observation may stand in for an account in a history point of another scan. */
export const CARRY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const isRecent = (observedAt: string, pointAt: string) =>
  Date.parse(pointAt) - Date.parse(observedAt) <= CARRY_MAX_AGE_MS;

/**
 * Stricter than being fit to show: a history point also refuses a value that a later inventory
 * left behind (a cancel keeps it on screen as it was) and one that has grown old.
 */
export const steamForPoint = (row: AccountStats, pointAt: string): number | null =>
  row.scanned_at !== null && !row.superseded && isRecent(row.scanned_at, pointAt) ? confirmedSteam(row) : null;

export const lisForPoint = (row: AccountStats, pointAt: string): number | null =>
  row.lis && isRecent(row.lis.scanned_at, pointAt) ? confirmedLis(row) : null;
