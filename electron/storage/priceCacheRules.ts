import { isFiniteNumber, isRecord } from "./decode";

export const PRICE_TTL_SECONDS = 6 * 60 * 60;
export const MISSING_PRICE_TTL_SECONDS = 6 * 60 * 60;
/** Steam says there is no price and the inventory says the item cannot be sold. */
export const UNMARKETABLE_MISSING_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface PriceRecord {
  /** 0 when no price has ever been found. */
  price: number;
  source: string;
  rawLowest: string;
  rawMedian: string;
  /** Unix seconds of the price, or of the first "no price" answer. */
  updatedAt: number;
  /** Unix seconds of the latest "no price" answer. */
  missingAt?: number;
}

export const isPriceRecord = (value: unknown): value is PriceRecord =>
  isRecord(value) && isFiniteNumber(value.price) && isFiniteNumber(value.updatedAt);

export interface PriceStatus {
  /** The price is current. */
  fresh: boolean;
  /** Steam should be asked again. */
  needsFetch: boolean;
}

export const priceStatus = (
  record: PriceRecord | undefined,
  nowSeconds: number,
  missingTtlSeconds = MISSING_PRICE_TTL_SECONDS,
): PriceStatus => {
  if (!record) {
    return { fresh: false, needsFetch: true };
  }
  if (record.price > 0 && nowSeconds - record.updatedAt <= PRICE_TTL_SECONDS) {
    return { fresh: true, needsFetch: false };
  }
  const recentlyMissing = record.missingAt !== undefined && nowSeconds - record.missingAt <= missingTtlSeconds;
  return { fresh: false, needsFetch: !recentlyMissing };
};
