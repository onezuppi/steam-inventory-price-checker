import assert from "node:assert/strict";
import { test } from "node:test";
import { priceOrDash } from "../src/lib/format";
import { buildHeadline } from "../src/lib/headline";
import { accountSubtitle } from "../src/lib/messages";
import { makeRow } from "./support/rows";

const scanned = (value: number, patch = {}) =>
  makeRow({ scanned_at: "2026-01-02T00:00:00.000Z", total_value_usd: value, complete: true, ...patch });
const points = [
  { ts: "2026-01-01T00:00:00.000Z", value: 80, items: 1, coverage: "a", covered: 1, listed: 1, legacy: false, approxSince: null },
  { ts: "2026-01-02T00:00:00.000Z", value: 85, items: 1, coverage: "a", covered: 1, listed: 1, legacy: false, approxSince: null },
];
const headlineOf = (row: ReturnType<typeof makeRow>) =>
  buildHeadline({ isAll: false, rows: [row], totalItems: 1, points, provider: "steam" });

test("the change is shown when the headline is the last saved scan", () => {
  assert.equal(headlineOf(scanned(85)).delta, 5);
});

test("a live or unsaved value is not given the change between two older scans", () => {
  assert.equal(headlineOf(scanned(730)).delta, null);
  assert.equal(headlineOf(scanned(730)).deltaPercent, null);
  assert.equal(headlineOf(scanned(85, { complete: false })).delta, null);
});

test("the account being scanned shows how many prices are left", () => {
  assert.equal(accountSubtitle(1, scanned(1, { pending_types: 4 }), undefined).text, "pricing, 4 left");
  assert.equal(accountSubtitle(1, scanned(1), undefined).text, "scanning");
  assert.equal(accountSubtitle(2, scanned(1, { pending_types: 4 }), undefined).text, "queued #2");
});

test("an unknown price is a dash, not $0.00", () => {
  assert.equal(priceOrDash(0), "-");
  assert.equal(priceOrDash(0.03), "$0.03");
});
