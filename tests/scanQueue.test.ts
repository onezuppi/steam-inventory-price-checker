import assert from "node:assert/strict";
import { test } from "node:test";
import { enqueue, refusalMessage, scanOrder } from "../src/lib/scanQueue";

test("a target already running or waiting is not queued twice", () => {
  assert.deepEqual(enqueue(["b"], "a", "a"), ["b"]);
  assert.deepEqual(enqueue(["b"], "a", "b"), ["b"]);
  assert.deepEqual(enqueue(["b"], "a", "c"), ["b", "c"]);
});

test("the running scan is first in line", () => {
  assert.deepEqual(scanOrder(["b", "c"], "a"), { a: 1, b: 2, c: 3 });
  assert.deepEqual(scanOrder([], null), {});
});

test("J: a refused start says why", () => {
  assert.equal(refusalMessage("A scan is already running"), "Could not start the scan: A scan is already running");
});
