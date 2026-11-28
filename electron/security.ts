import type { WebContents } from "electron";

/** True when `target` is the application's own page: same dev server, or the same local file. */
export const isAppUrl = (target: string, appUrl: string): boolean => {
  try {
    const next = new URL(target);
    const own = new URL(appUrl);
    if (own.protocol === "file:") {
      return next.protocol === "file:" && next.host === own.host && next.pathname === own.pathname;
    }
    return next.origin === own.origin;
  } catch {
    return false;
  }
};

/** The window shows only the application: no navigation elsewhere, no new windows. */
export const lockDownNavigation = (contents: WebContents, appUrl: string): void => {
  const block = (event: { preventDefault(): void }, url: string) => {
    if (!isAppUrl(url, appUrl)) {
      event.preventDefault();
    }
  };
  contents.on("will-navigate", block);
  contents.on("will-redirect", block);
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
};
