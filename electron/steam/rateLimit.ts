/** Waits used when Steam sends no Retry-After. One more refusal after the last one blocks. */
const BACKOFF_MS = [30_000, 60_000, 120_000];
const MIN_WAIT_MS = 5_000;
/** Longer waits are not sat through: requests stop and the user is told when to come back. */
const LONGEST_INLINE_WAIT_MS = 120_000;
const BLOCK_MS = 5 * 60_000;

export const parseRetryAfter = (header: string | null, now: number): number | null => {
  if (!header) {
    return null;
  }
  if (/^\d+$/.test(header.trim())) {
    return Number(header) * 1000;
  }
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(date - now, 0);
};

const clockTime = (timestamp: number) => {
  // Rounded up, so that the shown minute is never too early.
  const date = new Date(Math.ceil(timestamp / 60_000) * 60_000);
  return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
};

/** No request is sent while this is in force. */
export class SteamBlockedError extends Error {
  constructor(until: number) {
    super(`Steam is rate limiting requests. Nothing more will be sent for now; try again after ${clockTime(until)}`);
  }
}

export const createRateLimit = (now: () => number) => {
  let refusals = 0;
  let blockedUntil = 0;

  return {
    assertOpen() {
      if (now() < blockedUntil) {
        throw new SteamBlockedError(blockedUntil);
      }
    },
    succeeded() {
      refusals = 0;
    },
    /** Records a 429. Returns how long to wait before retrying, or throws once requests must stop. */
    refused(retryAfterHeader: string | null): number {
      const retryAfter = parseRetryAfter(retryAfterHeader, now());
      const wait = Math.max(retryAfter ?? BACKOFF_MS[refusals] ?? BLOCK_MS, MIN_WAIT_MS);
      refusals += 1;
      if (refusals > BACKOFF_MS.length || wait > LONGEST_INLINE_WAIT_MS) {
        refusals = 0;
        blockedUntil = now() + Math.max(retryAfter ?? 0, BLOCK_MS);
        throw new SteamBlockedError(blockedUntil);
      }
      return wait;
    },
  };
};
