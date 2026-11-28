/** The user cancelled the scan. */
export class CancelledError extends Error {
  constructor() {
    super("Scan cancelled");
  }
}

export const throwIfCancelled = (signal?: AbortSignal): void => {
  if (signal?.aborted) {
    throw new CancelledError();
  }
};

export const abortableSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    throwIfCancelled(signal);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new CancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

export interface TimedRequest {
  fetch: typeof fetch;
  url: string;
  headers: Record<string, string>;
  timeoutMs: number;
  signal?: AbortSignal;
}

/**
 * Fetches and reads the body under one deadline that the caller can also cancel.
 * (AbortSignal.any is not available in this Electron's Node.)
 */
export const fetchText = async ({ fetch, url, headers, timeoutMs, signal }: TimedRequest) => {
  throwIfCancelled(signal);
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, timeoutMs);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    const body = await response.text();
    return { status: response.status, ok: response.ok, headers: response.headers, body };
  } catch (error) {
    throwIfCancelled(signal);
    throw (error as Error).name === "AbortError" ? new Error("request timeout") : error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
};
