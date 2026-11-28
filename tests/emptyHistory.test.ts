import assert from "node:assert/strict";
import test from "node:test";
import { emptyHistoryText } from "../src/lib/historyView";

test("a new user is not told about scans of earlier versions", () => {
  assert.doesNotMatch(emptyHistoryText("lis", false, true).chart, /earlier versions/);
});

test("someone with older history learns why the LIS-SKINS chart is empty", () => {
  assert.match(emptyHistoryText("lis", true, true).chart, /earlier versions hold only Steam values/);
});
