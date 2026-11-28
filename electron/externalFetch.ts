export type NetFetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Requests to Steam and LIS-SKINS go through Chromium's network stack (`net.fetch`).
 * Steam answered HTTP 429 to the Node `fetch` built into Electron 45, while `net.fetch`
 * and Node 22 got HTTP 200 from the same PC at the same time.
 */
export const createExternalFetch =
  (netFetch: NetFetch): typeof fetch =>
  (input, init) =>
    // No cookies are kept between requests, and prices must never come from an HTTP cache.
    netFetch(String(input), { ...init, credentials: "omit", cache: "no-store" });
