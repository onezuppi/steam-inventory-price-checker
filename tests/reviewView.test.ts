// Findings 6, 8 and 11 of the external review, on the renderer side.
import assert from "node:assert/strict";
import test from "node:test";
import type { HistoryEntry } from "../shared/types";
import { buildHeadline, lastScanAt } from "../src/lib/headline";
import { comparable, scanRows, scopeHistory } from "../src/lib/historyView";
import { itemColumns, itemDefaultSort, itemsOf, sortItems } from "../src/lib/itemSort";
import { valuationNotes } from "../src/lib/valuation";
import { IDS } from "./support/fakeSteam";
import { makeItem, makeRow } from "./support/rows";

const [A, B] = IDS;
const point = (day: number, accounts: Record<string, number>, legacy?: "legacy"): HistoryEntry => ({
  ts: `2026-01-0${day}T00:00:00.000Z`,
  total: null,
  items: 1,
  accounts,
  ...(legacy ? {} : { v: 2 as const }),
});

test("8: adding an account is not a gain", () => {
  const points = scopeHistory([point(1, { [A]: 100 }), point(2, { [A]: 100, [B]: 50 })], "all", "steam", [A, B]);
  assert.deepEqual(points.map((entry) => [entry.value, entry.covered, entry.listed]), [[100, 1, 2], [150, 2, 2]]);
  assert.deepEqual(scanRows(points).map((row) => row.delta), [null, null]);
  const scanned_at = point(2, {}).ts;
  const rows = [makeRow({ total_value_usd: 100, scanned_at }), makeRow({ id64: B, total_value_usd: 50, scanned_at })];
  const headline = buildHeadline({ isAll: true, rows, totalItems: 2, points, provider: "steam" });
  assert.deepEqual([headline.delta, headline.coverageChanged], [null, true]);
});

test("8: points covering the same accounts are compared", () => {
  const points = scopeHistory([point(1, { [A]: 100 }), point(2, { [A]: 120 })], "all", "steam", [A, B]);
  assert.deepEqual(scanRows(points).map((row) => row.delta), [20, null]);
});

test("6: legacy points stay visible, marked, and are no base for a change", () => {
  const history = [point(1, { [A]: 0 }, "legacy"), point(2, { [A]: 100 })];
  const points = scopeHistory(history, A, "steam", [A]);
  assert.deepEqual(points.map((entry) => [entry.value, entry.legacy]), [[0, true], [100, false]]);
  assert.equal(comparable(points[0], points[1]), false);
  assert.deepEqual(scanRows(points).map((row) => row.delta), [null, null]);
});

test("4 and 6: stale and legacy values are explained", () => {
  const stale = valuationNotes([makeRow({ stale_since: "2026-01-02T10:00:00.000Z" })], "steam", 0);
  assert.match(stale.join(" "), /earlier Steam prices from .*Jan.*not saved to history/i);
  const legacy = valuationNotes([makeRow({ legacy: true })], "steam", 0);
  assert.match(legacy.join(" "), /earlier version.*completeness is unknown/i);
});

test("11: the provider leads the item table and its default order", () => {
  const x = makeItem({ name: "X", total: 200, lisTotal: 10 });
  const y = makeItem({ name: "Y", total: 100, lisTotal: 90 });
  const order = (provider: "lis" | "steam") =>
    sortItems([x, y], itemDefaultSort(provider), provider).map((item) => item.name);
  assert.deepEqual([order("lis"), order("steam")], [["Y", "X"], ["X", "Y"]]);
  assert.deepEqual(itemColumns("lis").map((column) => column.key).slice(2, 4), ["lisPrice", "price"]);
  assert.deepEqual(itemColumns("lis").map((column) => column.key).slice(5), ["lisTotal", "total"]);
  assert.deepEqual(itemColumns("steam").map((column) => column.key).slice(5), ["total", "lisTotal"]);
});

test("1 and 11: a provider's table holds only what its own valuation counted", () => {
  const kept = makeItem({ name: "Old", steamAmount: 1, lisAmount: 0 });
  const fresh = makeItem({ name: "New", steamAmount: 0, lisAmount: 3 });
  assert.deepEqual(itemsOf([kept, fresh], "steam").map((item) => item.name), ["Old"]);
  assert.deepEqual(itemsOf([kept, fresh], "lis").map((item) => item.name), ["New"]);
});

test("4: no change is claimed next to a value built on earlier prices", () => {
  const points = scopeHistory([point(1, { [A]: 90 }), point(2, { [A]: 100 })], A, "steam", [A]);
  const delta = (patch: Parameters<typeof makeRow>[0], provider: "steam" | "lis" = "steam") =>
    buildHeadline({
      isAll: false,
      rows: [makeRow({ scanned_at: points[1].ts, ...patch })],
      totalItems: 1,
      points,
      provider,
    }).delta;
  assert.equal(delta({}), 10);
  assert.equal(delta({ stale_since: "2026-01-01T00:00:00.000Z" }), null);
  const lis = { total: 100, scanned_at: points[1].ts, unlisted_types: 0, complete: true, stale_since: null };
  assert.equal(delta({ lis }, "lis"), 10);
  assert.equal(delta({ lis, lis_stale: true }, "lis"), null);
});

test("4: the last scan time is that of the shown data, recorded in history or not", () => {
  const row = makeRow({ scanned_at: "2026-01-05T00:00:00.000Z" });
  assert.equal(lastScanAt(false, [row], "2026-01-09T00:00:00.000Z"), "2026-01-05T00:00:00.000Z");
  assert.equal(lastScanAt(true, [row], "2026-01-09T00:00:00.000Z"), "2026-01-09T00:00:00.000Z");
  assert.equal(lastScanAt(false, [], "2026-01-09T00:00:00.000Z"), "");
});
