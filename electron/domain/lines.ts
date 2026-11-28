import { roundCents, sum } from "../../shared/money";
import type { InventorySnapshot, LisQuote, SteamQuote, ValuationLines } from "./results";

type Quote = SteamQuote | LisQuote;

const isLisQuote = (quote: Quote): quote is LisQuote => "url" in quote;

/** The inventory, priced from a book. */
export const priceLines = (snapshot: InventorySnapshot, book: Record<string, Quote>): ValuationLines =>
  Object.fromEntries(
    Object.entries(snapshot.name_counts).map(([name, amount]) => {
      const quote = Object.hasOwn(book, name) ? book[name] : undefined;
      if (!quote || quote.price <= 0) {
        return [name, { amount, price: 0, pricedAt: null, stale: false }];
      }
      const extra = isLisQuote(quote)
        ? { url: quote.url, count: quote.count }
        : quote.approximate
          ? { approximate: true }
          : {};
      return [name, { amount, price: quote.price, pricedAt: quote.updatedAt, stale: quote.stale, ...extra }];
    }),
  );

/**
 * The one rounding rule: an account's stack of one item is worth whole cents, and every total is
 * a sum of such stacks. So item rows, account values and the total of all accounts add up.
 */
export const lineValue = (line: { price: number; amount: number }): number => roundCents(line.price * line.amount);

export const linesTotal = (lines: ValuationLines): number =>
  roundCents(sum(Object.values(lines).map(lineValue)));

export const unpricedTypes = (lines: ValuationLines): number =>
  Object.values(lines).filter((line) => line.price <= 0).length;

const oldestDate = (lines: ValuationLines, wanted: "stale" | "approximate", undated: string): string | null => {
  const dates = Object.values(lines)
    .filter((line) => line[wanted] && line.price > 0)
    .map((line) => line.pricedAt ?? undated);
  return dates.sort()[0] ?? null;
};

/** The date of the oldest stand-in price, or null when every price is current. */
export const staleSince = (lines: ValuationLines, undated: string) => oldestDate(lines, "stale", undated);

/** The date of the oldest price Steam no longer lists, or null when there is none. */
export const approxSince = (lines: ValuationLines, undated: string) => oldestDate(lines, "approximate", undated);
