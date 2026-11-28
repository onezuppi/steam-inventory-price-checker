import assert from "node:assert/strict";
import test from "node:test";
import { accountProblem } from "../shared/accountRules";
import { buildHeadline, heroNote } from "../src/lib/headline";
import { scopeHistory, visibleHistory } from "../src/lib/historyView";
import { accountSubtitle, headerMessages, readableError } from "../src/lib/messages";
import { IDS } from "./support/fakeSteam";
import { ACCOUNTS } from "./support/harness";
import { makeRow } from "./support/rows";

const row = makeRow;

test("bug 7: nothing claims a saved scan before one exists", () => {
  assert.equal(heroNote(0), null);
  assert.equal(heroNote(1), "First scan saved. Change shows up after the next one.");
});

test("bug 1: the headline comes from the summary, or from the selected row", () => {
  const base = { totalItems: 9, points: [], provider: "steam" as const };
  const all = buildHeadline({ ...base, isAll: true, rows: [row(), row({ id64: IDS[1] })] });
  assert.deepEqual([all.amount.value, all.assets, all.delta], [200, 9, null]);
  const one = buildHeadline({ ...base, isAll: false, rows: [row({ assets_count: null })] });
  assert.deepEqual([one.amount.value, one.assets], [100, null]);
});

test("the headline change compares the last two history points", () => {
  const points = [
    { ts: "a", value: 100, items: 1, coverage: "a", covered: 1, listed: 1, legacy: false, approxSince: null },
    { ts: "b", value: 150, items: 1, coverage: "a", covered: 1, listed: 1, legacy: false, approxSince: null },
  ];
  const rows = [row({ total_value_usd: 150, scanned_at: "b" })];
  const headline = buildHeadline({ isAll: true, rows, totalItems: 0, points, provider: "steam" });
  assert.deepEqual([headline.delta, headline.deltaPercent], [50, 50]);
});

test("bug 3: a failed row is marked in the account list and the header", () => {
  const failed = row({ ok: false, error: "rate limited" });
  assert.deepEqual(accountSubtitle(undefined, failed, undefined), {
    text: "Scan failed",
    failed: true,
    title: "Last scan failed: rate limited. Showing the last known value.",
  });
  assert.equal(accountSubtitle(1, failed, undefined).text, "scanning");
  assert.equal(accountSubtitle(undefined, row({}), undefined).text, "steam");

  const sources = { notices: ["notice"], loadError: null, scanError: null, progressErrors: ["acc1: rate limited"] };
  assert.deepEqual(headerMessages({ ...sources, rows: [failed], scope: "all" }), ["notice", "acc1: rate limited"]);
  assert.deepEqual(headerMessages({ ...sources, progressErrors: [], rows: [failed], scope: IDS[1] }), ["notice"]);
});

test("bug 6: the add form explains a malformed SteamID64", () => {
  assert.match(accountProblem({ nickname: "a", id64: "../abc" }, []) ?? "", /Invalid SteamID64/);
  assert.equal(accountProblem({ nickname: "", id64: IDS[0] }, []), "Fill nickname and SteamID64");
  assert.equal(accountProblem({ nickname: "a", id64: IDS[0] }, ACCOUNTS), "This SteamID64 is already added");
  assert.equal(accountProblem({ nickname: "a", id64: IDS[0] }, []), null);
});

test("IPC error wrappers are removed from messages", () => {
  const wrapped = new Error("Error invoking remote method 'save-accounts': Error: Invalid SteamID64");
  assert.equal(readableError(wrapped), "Invalid SteamID64");
});

test("history is scoped to an account and a time range", () => {
  const entry = (day: number, accounts: Record<string, number>) => ({
    ts: `2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`,
    total: day,
    items: 1,
    accounts,
  });
  const history = [entry(1, { [IDS[1]]: 1 }), entry(2, { [IDS[0]]: 2 }), entry(20, { [IDS[0]]: 20 })];
  const listed = [IDS[0], IDS[1]];
  assert.deepEqual(scopeHistory(history, IDS[0], "steam", listed).map((point) => point.value), [2, 20]);

  const all = scopeHistory(history, "all", "steam", listed);
  const now = Date.parse("2026-01-21T00:00:00.000Z");
  // Only one point falls inside the window, so the one before it starts the line.
  assert.deepEqual(visibleHistory(all, "7d", now).map((point) => point.value), [2, 20]);
  assert.equal(visibleHistory(all, "all", now).length, 3);
});
