/** A decoded file. `lossy` means some of the stored content could not be kept. */
export interface Decoded<T> {
  value: T;
  lossy: boolean;
  /** What was wrong, when there is something more useful to say than "damaged". */
  problem?: string;
  /** Written by an earlier version: the original is kept before anything rewrites it. */
  upgrade?: boolean;
  /** Why the app must not rewrite this file until the user has fixed it. */
  blocked?: string;
}

export const isDateText = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Keeps the entries that pass the guard and reports whether any were rejected. */
export const decodeMap = <T>(raw: unknown, guard: (value: unknown) => value is T): Decoded<Record<string, T>> => {
  if (!isRecord(raw)) {
    throw new Error("expected an object");
  }
  const entries = Object.entries(raw);
  const kept = entries.filter((entry): entry is [string, T] => guard(entry[1]));
  return { value: Object.fromEntries(kept), lossy: kept.length !== entries.length };
};
