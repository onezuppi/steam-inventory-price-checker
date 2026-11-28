// Open findings on the renderer side: breakdown note, accounts column, chart ranges and empty texts.
import assert from "node:assert/strict";
import test from "node:test";
import type { HistoryEntry } from "../shared/types";
import { breakdownNotes } from "../src/lib/breakdown";
import { chartPlaceholder, emptyHistoryText, scopeHistory, visibleHistory } from "../src/lib/historyView";
import { holdersOf, sortItems } from "../src/lib/itemSort";
import { IDS } from "./support/fakeSteam";
import { makeItem, makeRow } from "./support/rows";

const [A, B] = IDS;

test("a missing item breakdown is said for the accounts in view only", () => {
  const rows = [makeRow({ nickname: "old" }), makeRow({ id64: B, nickname: "new" })];
  assert.match(breakdownNotes([A], rows).join(" "), /no item breakdown for old.*earlier version.*scan/i);
  assert.deepEqual(breakdownNotes([A], [rows[1]]), []);
});

test("the accounts column counts and sorts by the chosen provider only", () => {
  const held = (id64: string, steamAmount: number, lisAmount: number) => ({
    id64,
    nickname: id64,
    steamAmount,
    lisAmount,
  });
  const split = makeItem({ name: "Split", accounts: [held(A, 1, 0), held(B, 0, 1)] });
  const both = makeItem({ name: "Both", accounts: [held(A, 1, 1), held(B, 1, 1)] });

  assert.deepEqual(holdersOf(split, "steam").map((entry) => entry.id64), [A]);
  assert.deepEqual(holdersOf(split, "lis").map((entry) => entry.id64), [B]);
  const sorted = sortItems([split, both], { key: "accounts", direction: "desc" }, "steam");
  assert.deepEqual(sorted.map((item) => item.name), ["Both", "Split"]);
});

const entry = (day: number): HistoryEntry => ({
  v: 2,
  ts: `2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`,
  total: day,
  items: 1,
  accounts: { [A]: day },
});
const points = scopeHistory([entry(1), entry(2), entry(20)], A, "steam", [A]);

test("a chart range shows only points inside it", () => {
  const now = Date.parse("2026-01-21T00:00:00.000Z");
  assert.deepEqual(visibleHistory(points, "7d", now).map((point) => point.value), [20]);
  assert.deepEqual(visibleHistory(points, "7d", now + 40 * 86_400_000), []);
  assert.equal(visibleHistory(points, "all", now).length, 3);
});

test("the chart says why a range has no line", () => {
  assert.equal(chartPlaceholder(points, [], "7d", "empty"), "No scans in the last 7 days.");
  assert.equal(chartPlaceholder(points, [points[2]], "30d", "empty"), "Only one scan in the last 30 days.");
  assert.equal(chartPlaceholder([points[2]], [points[2]], "all", "empty"), "One scan saved. Run another to draw the line.");
  assert.equal(chartPlaceholder([], [], "7d", "empty"), "empty");
});

test("the empty Steam chart speaks of all accounts or of one account", () => {
  const all = emptyHistoryText("steam", false, true).chart;
  assert.doesNotMatch(all, /this account/);
  assert.match(all, /no scans saved yet/i);
  assert.match(emptyHistoryText("steam", false, false).chart, /no scans saved for this account yet/i);
});

test("history that includes none of the listed accounts is not called missing", () => {
  assert.match(emptyHistoryText("steam", true, true).chart, /no saved scan includes any of the listed accounts/i);
  assert.match(emptyHistoryText("steam", true, false).chart, /no saved scan includes this account/i);
  assert.match(emptyHistoryText("steam", true, true).table, /no saved scan includes/i);
  assert.match(emptyHistoryText("lis", true, true).chart, /LIS-SKINS value for any of the listed accounts/);
  assert.match(emptyHistoryText("lis", true, false).chart, /LIS-SKINS value for this account/);
});
