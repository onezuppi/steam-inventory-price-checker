import { CancelledError, fetchText, throwIfCancelled } from "../abort";
import { createRateLimit, SteamBlockedError } from "./rateLimit";

const MIN_DELAY_MS = 4200;
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_ATTEMPTS = 5;

export interface HttpDeps {
  fetch: typeof fetch;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  now: () => number;
}

/** What a caller may pass along with a request. */
export interface RequestContext {
  signal?: AbortSignal;
  /** Called before a rate limit pause. */
  onRateLimit?: (waitMs: number) => void;
}

export interface JsonRequestOptions extends RequestContext {
  /** Statuses that will not get better on retry. */
  fatalStatuses?: number[];
}

export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    /** The error carried `{"success": false}`. */
    readonly deniedByBody = false,
  ) {
    super(`Steam HTTP ${status}`);
  }
}

class RateLimitedError extends Error {
  constructor(readonly waitMs: number) {
    super("rate limited");
  }
}

const parseJson = (body: string, status: number): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`Steam returned an unreadable response (HTTP ${status})`);
  }
};

const isFailureAnswer = (body: string): boolean => {
  try {
    return JSON.parse(body)?.success === false;
  } catch {
    return false;
  }
};

/** All Steam requests share one gate that keeps them apart, and one rate limit state. */
export const createSteamHttp = ({ fetch, sleep, now }: HttpDeps) => {
  const rateLimit = createRateLimit(now);
  let nextSlotAt = 0;

  let pausedUntil = 0;

  // Each caller reserves its own slot, so parallel callers cannot fire together.
  const gate = async (signal?: AbortSignal) => {
    for (;;) {
      const knownPause = pausedUntil;
      const slot = Math.max(now(), nextSlotAt, pausedUntil);
      nextSlotAt = slot + MIN_DELAY_MS;
      if (slot > now()) {
        await sleep(slot - now(), signal);
      }
      throwIfCancelled(signal);
      rateLimit.assertOpen();
      // Checked again right before sending: if a refusal arrived during the wait, wait that out too.
      if (pausedUntil === knownPause) {
        return;
      }
    }
  };

  const getText = async (url: string, accept: string, signal?: AbortSignal) => {
    rateLimit.assertOpen();
    await gate(signal);
    const headers = {
      Accept: accept,
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    };
    const response = await fetchText({ fetch, url, headers, timeoutMs: REQUEST_TIMEOUT_MS, signal });
    if (response.status === 429) {
      const waitMs = rateLimit.refused(response.headers.get("retry-after"));
      const until = now() + waitMs;
      // A longer pause voids the slots handed out before it. A refusal that does not move the
      // pause must leave them reserved, or two requests would get the same one.
      if (until > pausedUntil) {
        pausedUntil = until;
        nextSlotAt = until;
      }
      throw new RateLimitedError(waitMs);
    }
    rateLimit.succeeded();
    return response;
  };

  const attemptJson = async (url: string, options: JsonRequestOptions): Promise<unknown> => {
    const accept = "application/json,text/plain;q=0.9,*/*;q=0.8";
    const { status, ok, body } = await getText(url, accept, options.signal);
    if (!ok) {
      throw new HttpStatusError(status, isFailureAnswer(body));
    }
    return parseJson(body, status);
  };

  const isFinal = (error: unknown, options: JsonRequestOptions) =>
    error instanceof CancelledError ||
    error instanceof SteamBlockedError ||
    (error instanceof HttpStatusError && Boolean(options.fatalStatuses?.includes(error.status)));

  const getJson = async (url: string, options: JsonRequestOptions = {}): Promise<unknown> => {
    // Rate limit refusals are counted by the rate limit itself, not as failed attempts.
    for (let attempt = 1; ; ) {
      try {
        return await attemptJson(url, options);
      } catch (error) {
        if (error instanceof RateLimitedError) {
          options.onRateLimit?.(error.waitMs);
          // The gate holds the next request until the wait is over.
          continue;
        }
        if (isFinal(error, options) || attempt >= MAX_ATTEMPTS) {
          throw error;
        }
        const serverError = error instanceof HttpStatusError && error.status >= 500;
        await sleep((serverError ? 1000 : 500) * attempt, options.signal);
        attempt += 1;
      }
    }
  };

  return { getJson, getText };
};

export type SteamHttp = ReturnType<typeof createSteamHttp>;
