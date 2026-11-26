// High finding 4 (marks) and medium finding 9 of the second review, on the renderer side.
import assert from "node:assert/strict";
import test from "node:test";
import type { AccountStats, HistoryEntry } from "../shared/types";
import { decodeHistory } from "../electron/storage/historyStore";
import { buildHeadline } from "../src/lib/headline";
import { scopeHistory } from "../src/lib/historyView";
import { sourceLabel } from "../src/lib/itemSort";
import { accountSubtitle } from "../src/lib/messages";
import { valuationNotes } from "../src/lib/valuation";
import { IDS } from "./support/fakeSteam";
import { makeItem, makeRow } from "./support/rows";

const [A, B] = IDS;
const SINCE = "2026-01-03T12:00:00.000Z";
const at = (day: number) => `2026-02-0${day}T00:00:00.000Z`;
const point = (day: number, accounts: Record<string, number>): HistoryEntry => ({
  v: 2,
  ts: at(day),
  total: null,
  items: 1,
  accounts,
});
const points = scopeHistory([point(1, { [A]: 90 }), point(2, { [A]: 100 })], A, "steam", [A]);
const deltaOf = (patch: Partial<AccountStats>) =>
  buildHeadline({
    isAll: false,
    rows: [makeRow({ scanned_at: at(2), ...patch })],
    totalItems: 1,
    points,
    provider: "steam",
  }).delta;

test("medium 9: the change is shown only beside the value of the last recorded point", () => {
  assert.equal(deltaOf({}), 10);
  assert.equal(deltaOf({ ok: false, error: "HTTP 403" }), null, "after a failed scan");
  assert.equal(deltaOf({ superseded: true }), null, "after a cancel that left the value behind");
  assert.equal(deltaOf({ scanned_at: at(3) }), null, "a newer scan that was not recorded");
});

test("medium 9: an account the last point does not cover removes the change of all accounts", () => {
  const history = [point(1, { [A]: 90 }), point(2, { [A]: 100 })];
  const rows = [makeRow({ scanned_at: at(2) }), makeRow({ id64: B, scanned_at: at(1), total_value_usd: 0 })];
  const all = scopeHistory(history, "all", "steam", [A, B]);
  assert.equal(buildHeadline({ isAll: true, rows, totalItems: 1, points: all, provider: "steam" }).delta, null);
});

test("high 4: an approximate value is marked with its price date in headline, rows, history and items", () => {
  const row = makeRow({ approx_since: SINCE });
  assert.match(valuationNotes([row], "steam", 0).join(" "), /approximate.*3 Jan/i);
  const subtitle = accountSubtitle(undefined, row, undefined);
  assert.match(subtitle.text, /approx.*3 Jan/i);
  const entry: HistoryEntry = { ...point(1, { [A]: 100, [B]: 5 }), approx: { [A]: SINCE } };
  assert.equal(scopeHistory([entry], "all", "steam", [A, B])[0].approxSince, SINCE);
  assert.equal(scopeHistory([entry], B, "steam", [A, B])[0].approxSince, null);
  assert.deepEqual(decodeHistory([entry]).value, [entry]);
  const item = makeItem({ priceApproximate: true, steamPriceAt: SINCE });
  assert.match(sourceLabel(item, "steam"), /approximate.*3 Jan/i);
});
