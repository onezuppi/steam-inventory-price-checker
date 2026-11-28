import type { AccountEntry, AccountStats } from "../../shared/types";
import { dateTime } from "./format";

/** Electron prefixes errors thrown in the main process with the channel name. */
export const readableError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, "");
};

export interface Subtitle {
  text: string;
  failed: boolean;
  title?: string;
}

const pricingSubtitle = (row: AccountStats | undefined): Subtitle | null =>
  row && row.pending_types > 0 ? { text: `pricing, ${row.pending_types} left`, failed: false } : null;

const problemSubtitle = (row: AccountStats): Subtitle | null => {
  const partial = row.scanned_at !== null && !row.complete;
  if (!row.error && !partial) {
    return null;
  }
  const kept = partial
    ? "The value shown is only a lower bound."
    : row.scanned_at
      ? "Showing the last known value."
      : "";
  // A lower bound already says what happened. A kept value needs to say that the scan failed.
  const failure = partial ? `${row.error}.` : `Last scan failed: ${row.error}.`;
  const reason = row.error ? failure : "Not every price was loaded.";
  return { text: partial ? "Incomplete" : "Scan failed", failed: true, title: `${reason} ${kept}`.trim() };
};

const doubtSubtitle = (row: AccountStats): Subtitle | null => {
  if (row.legacy) {
    const title = "From an earlier version or from history alone: whether this value was complete is unknown.";
    return { text: "Unverified", failed: false, title };
  }
  if (row.stale_since || row.lis?.stale_since) {
    return { text: "Old prices", failed: false, title: "Some prices could not be refreshed. See the account for dates." };
  }
  if (!row.approx_since) {
    return null;
  }
  const since = dateTime.format(new Date(row.approx_since));
  const title = `Steam no longer lists a price for some items. Their last known price is counted, from ${since} on.`;
  return { text: `Approx. ${since}`, failed: false, title };
};

/** The second line of an account in the list: queue position, then trouble, then Steam name. */
export const accountSubtitle = (
  queueOrder: number | undefined,
  row: AccountStats | undefined,
  account: AccountEntry | undefined,
): Subtitle => {
  if (queueOrder && queueOrder > 1) {
    return { text: `queued #${queueOrder}`, failed: false };
  }
  const pricing = pricingSubtitle(row);
  if (pricing || queueOrder) {
    return pricing ?? { text: "scanning", failed: false };
  }
  return (
    (row && (problemSubtitle(row) ?? doubtSubtitle(row))) || {
      text: row?.steam_name || account?.steam_name || "",
      failed: false,
    }
  );
};

export interface MessageSources {
  notices: string[];
  loadError: string | null;
  scanError: string | null;
  progressErrors: string[];
  rows: AccountStats[];
  scope: string;
}

/** Everything the header must warn about, without repeats. */
export const headerMessages = (sources: MessageSources): string[] => {
  const { notices, loadError, scanError, progressErrors, rows, scope } = sources;
  const rowErrors = rows
    .filter((row) => row.error !== null && (scope === "all" || row.id64 === scope))
    .map((row) => `${row.nickname}: ${row.error}`);
  const single = [loadError, scanError].filter((message): message is string => message !== null);
  return [...new Set([...notices, ...single, ...progressErrors, ...rowErrors])];
};
