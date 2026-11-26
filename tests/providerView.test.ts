import assert from "node:assert/strict";
import test from "node:test";
import type { HistoryEntry } from "../shared/types";
import { scopeHistory } from "../src/lib/historyView";
import { formatAmount, rowAmount, scopeAmount, valuationNotes } from "../src/lib/valuation";
import { IDS } from "./support/fakeSteam";
import { makeRow } from "./support/rows";

const [A, B] = IDS;
const lis = { total: 70, scanned_at: "t", unlisted_types: 0, complete: true, stale_since: null };

test("E: amounts follow the provider and never borrow the other one", () => {
  const rows = [makeRow({ lis }), makeRow({ id64: B })];
  assert.deepEqual(rowAmount(rows[0], "lis"), { value: 70, atLeast: false });
  assert.deepEqual(rowAmount(rows[1], "lis"), { value: null, atLeast: false });
  assert.deepEqual(scopeAmount(rows, "steam"), { value: 200, atLeast: false });
  assert.deepEqual(scopeAmount(rows, "lis"), { value: 70, atLeast: true });
  assert.deepEqual(scopeAmount([rows[1]], "lis"), { value: null, atLeast: false });
  assert.equal(formatAmount({ value: null, atLeast: false }), "-");
  assert.equal(formatAmount({ value: 5, atLeast: true }), "≥ $5.00");
});

test("E: missing and incomplete data is explained", () => {
  const rows = [makeRow({ lis }), makeRow({ id64: B })];
  assert.match(valuationNotes(rows, "lis", 2).join(" "), /1 account has no LIS-SKINS value.*2 item types/);
  assert.deepEqual(valuationNotes(rows, "steam", 0), []);
  const partial = [makeRow({ complete: false, ok: false })];
  assert.match(valuationNotes(partial, "steam", 0).join(" "), /incomplete/i);
  const pending = [makeRow({ complete: false, pending_types: 3 })];
  assert.match(valuationNotes(pending, "steam", 0).join(" "), /still loading/i);
});

const point = (ts: string, accounts: Record<string, number>, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  ts,
  total: Object.values(accounts).reduce((sum, value) => sum + value, 0),
  items: 1,
  accounts,
  ...extra,
});

const values = (history: HistoryEntry[], scope: string, provider: "steam" | "lis", listed: string[] = [A, B]) =>
  scopeHistory(history, scope, provider, listed).map((entry) => entry.value);

test("E: LIS history never contains Steam numbers", () => {
  const history = [point("1", { [A]: 100 }), point("2", { [A]: 100 }, { lis: { total: 70, accounts: { [A]: 70 } } })];
  assert.deepEqual(values(history, "all", "lis"), [70]);
  assert.deepEqual(values(history, A, "lis"), [70]);
  assert.deepEqual(values(history, "all", "steam"), [100, 100]);
});

test("F: a partial point says how many accounts it covers", () => {
  const history = [point("1", { [A]: 100 }, { total: null })];
  const [partial] = scopeHistory(history, "all", "steam", [A, B]);
  assert.deepEqual([partial.value, partial.covered, partial.listed], [100, 1, 2]);
  assert.deepEqual(values(history, A, "steam"), [100]);
});

test("G: empty $0 points are skipped, real zeros stay", () => {
  const noData = point("1", {});
  const realZero = point("2", { [A]: 0 });
  const history = [noData, realZero, point("3", { [A]: 5 }), noData];
  assert.deepEqual(values(history, "all", "steam"), [0, 5]);
  assert.deepEqual(values(history, A, "steam"), [0, 5]);
});

test("D: the all-accounts series covers the accounts that are listed now", () => {
  const history = [point("1", { [A]: 100, [B]: 50 }), point("2", { [B]: 60 })];
  assert.deepEqual(values(history, "all", "steam", [B]), [50, 60]);
  assert.deepEqual(values(history, "all", "steam", [A]), [100]);
});
