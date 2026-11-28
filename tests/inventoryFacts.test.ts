import assert from "node:assert/strict";
import { test } from "node:test";
import { valueAccount } from "../electron/domain/valueAccount";
import { makeRow } from "./support/rows";

test("item counts follow the newest inventory even while the old Steam value is kept", () => {
  const previous = makeRow({ scanned_at: "2026-01-01T00:00:00.000Z", assets_count: 1, item_types: 1, complete: true });
  const { row } = valueAccount({
    previous,
    snapshot: { name_counts: { a: 2, b: 1 }, assets_count: 3, item_types: 2 },
    prices: { steamPrices: {}, lisPrices: {} },
    unknownTypes: 2,
    pendingTypes: 2,
    lisList: null, lisDoubtful: false,
    mode: "provisional",
    scannedAt: "2026-01-02T00:00:00.000Z",
  });
  assert.deepEqual([row.assets_count, row.item_types], [3, 2]);
  assert.equal(row.total_value_usd, previous.total_value_usd);
  assert.equal(row.scanned_at, previous.scanned_at);
});
