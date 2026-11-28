import { roundCents, sum } from "../../shared/money";
import type { AccountEntry, ItemRow } from "../../shared/types";
import { lineValue } from "./lines";
import type { PricedLine, ScanResults } from "./results";

interface Holding {
  account: AccountEntry;
  steam?: PricedLine;
  lis?: PricedLine;
}

const groupByName = (accounts: AccountEntry[], valuations: ScanResults["valuations"]) => {
  const holdings = new Map<string, Holding[]>();
  for (const account of accounts) {
    const { steam = {}, lis = {} } = valuations[account.id64] ?? {};
    for (const name of new Set([...Object.keys(steam), ...Object.keys(lis)])) {
      const holding = {
        account,
        steam: Object.hasOwn(steam, name) ? steam[name] : undefined,
        lis: Object.hasOwn(lis, name) ? lis[name] : undefined,
      };
      holdings.set(name, [...(holdings.get(name) ?? []), holding]);
    }
  }
  return holdings;
};

const totalOf = (lines: PricedLine[]) => roundCents(sum(lines.map(lineValue)));

/** One provider's side of an item, summed from each account's own lines. */
const side = (lines: PricedLine[]) => {
  const priced = lines.filter((line) => line.price > 0);
  // Accounts scanned at different times may hold different prices; the newest is shown.
  const newest = [...priced].sort((a, b) => (a.pricedAt ?? "").localeCompare(b.pricedAt ?? "")).at(-1);
  return {
    amount: sum(lines.map((line) => line.amount)),
    total: totalOf(lines),
    newest,
    varies: new Set(priced.map((line) => line.price)).size > 1,
    stale: priced.some((line) => line.stale),
    approximate: priced.filter((line) => line.approximate),
  };
};

const present = (lines: (PricedLine | undefined)[]) => lines.filter((line): line is PricedLine => Boolean(line));

const toItemRow = (name: string, holdings: Holding[]): ItemRow => {
  const steam = side(present(holdings.map((holding) => holding.steam)));
  const lis = side(present(holdings.map((holding) => holding.lis)));
  const steamPrice = steam.newest?.price ?? 0;
  const lisPrice = lis.newest?.price ?? 0;
  return {
    name,
    steamAmount: steam.amount,
    lisAmount: lis.amount,
    steamPrice,
    lisPrice,
    priceVaries: steam.varies,
    lisPriceVaries: lis.varies,
    pricePercentOfSteam: lisPrice > 0 && steamPrice > 0 ? roundCents((lisPrice / steamPrice) * 100) : null,
    total: steam.total,
    lisTotal: lis.total,
    accounts: holdings.map(({ account, ...held }) => ({
      id64: account.id64,
      nickname: account.nickname,
      steamAmount: held.steam?.amount ?? 0,
      lisAmount: held.lis?.amount ?? 0,
    })),
    priceUpdatedAt: lis.newest?.pricedAt ?? steam.newest?.pricedAt ?? null,
    priceStale: steam.stale,
    priceApproximate: steam.approximate.length > 0,
    steamPriceAt: steam.approximate.map((line) => line.pricedAt ?? "").sort()[0] || null,
    lisStale: lis.stale,
    marketUrl: lis.newest?.url ?? "",
    marketCount: lis.newest?.count ?? null,
  };
};

/** Item rows for one account, or for every listed account when `accountId` is "all". */
export const buildItemRows = (accountId: string, accounts: AccountEntry[], results: ScanResults): ItemRow[] => {
  const scope = accountId === "all" ? accounts : accounts.filter((account) => account.id64 === accountId);
  return [...groupByName(scope, results.valuations)]
    .map(([name, holdings]) => toItemRow(name, holdings))
    .sort((a, b) => b.total - a.total);
};
