import assert from "node:assert/strict";
import test from "node:test";
import { buildRows, failedRow } from "../electron/domain/rows";
import { buildHistoryEntry, buildSummary } from "../electron/domain/totals";
import { valueAccount } from "../electron/domain/valueAccount";
import { percentChange } from "../shared/money";
import type { HistoryEntry } from "../shared/types";
import { IDS } from "./support/fakeSteam";
import { ACCOUNTS } from "./support/harness";

const snapshot = { assets_count: 5, item_types: 2, name_counts: { A: 3, B: 2 } };
const steamPrices = { A: { price: 0.1, updatedAt: null, stale: false } };

const scanFirst = () => {
  const [first, second, third] = buildRows(ACCOUNTS, {}, []);
  const { row: scanned } = valueAccount({
    previous: first,
    snapshot,
    prices: { steamPrices, lisPrices: {} },
    unknownTypes: 0,
    pendingTypes: 0,
    lisList: null, lisDoubtful: false,
    mode: "final",
    scannedAt: "2026-01-01T00:00:00.000Z",
  });
  return [scanned, failedRow(second, "boom"), third];
};

test("an account value is rounded to cents and counts unpriced types", () => {
  const [scanned] = scanFirst();
  assert.equal(scanned.total_value_usd, 0.3);
  assert.equal(scanned.missing_prices, 1);
  assert.equal(scanned.change_percent, 100);
});

test("summary separates successful, failed and never scanned accounts", () => {
  const summary = buildSummary(scanFirst(), "now", []);
  assert.deepEqual(
    [summary.totalValue, summary.totalAccounts, summary.okAccounts, summary.errorAccounts, summary.totalItems],
    [0.3, 3, 1, 1, 5],
  );
});

test("a history point holds only accounts that have data", () => {
  assert.equal(buildHistoryEntry(scanFirst(), 5, "2026-01-01T00:00:00.000Z", { steam: false, lis: false }), null);
  // The failed and the never scanned account are not covered, so there is no overall total.
  assert.deepEqual(buildHistoryEntry(scanFirst(), 5, "2026-01-01T00:00:00.000Z", { steam: true, lis: false }), {
    v: 2,
    ts: "2026-01-01T00:00:00.000Z",
    total: null,
    items: 5,
    accounts: { [IDS[0]]: 0.3 },
  });
});

test("rows fall back to the latest history point that knows the account", () => {
  const history: HistoryEntry[] = [
    { ts: "a", total: 7, items: 1, accounts: { [IDS[0]]: 7 } },
    { ts: "b", total: 0, items: 0, accounts: {} },
  ];
  const [first, second] = buildRows(ACCOUNTS, {}, history);
  assert.deepEqual([first.total_value_usd, first.scanned_at, first.assets_count], [7, "a", null]);
  assert.equal(second.scanned_at, null);
});

test("percent change", () => {
  assert.equal(percentChange(100, 150), 50);
  assert.equal(percentChange(100, 75), -25);
  assert.equal(percentChange(3, 4), 33.33);
  assert.equal(percentChange(0, 5), 100);
  assert.equal(percentChange(0, 0), 0);
});
