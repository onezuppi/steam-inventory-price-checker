import assert from "node:assert/strict";
import test from "node:test";
import { parseTargets } from "../electron/domain/selectAccounts";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf } from "./support/harness";

const HOUR = 60 * 60 * 1000;

test("an account deleted and added again during a scan does not get that scan's result", async () => {
  const world = await createWorld();
  const app = world.boot();
  world.steam.hold.on(`/inventory/${IDS[1]}`);
  const scan = app.scan();
  await world.steam.hold.reached();
  await app.deleteAccount(IDS[0]);
  await app.addAccount({ nickname: "again", id64: IDS[0] });

  assert.equal((await rowOf(app, IDS[0])).scanned_at, null, "while the scan runs");
  world.steam.hold.release();
  await scan;

  assert.equal((await rowOf(app, IDS[0])).scanned_at, null, "after it is saved");
  assert.equal(Object.hasOwn((await app.getHistory()).at(-1)?.accounts ?? {}, IDS[0]), false);
});

test("an account whose inventory was being read at cancel is left out of the new point", async () => {
  const world = await createWorld();
  const app = world.boot();
  await app.scan();
  const before = await rowOf(app, IDS[1]);
  world.clock.now += HOUR;
  world.steam.hold.on(`/inventory/${IDS[1]}`);
  const scan = app.scan([IDS[0], IDS[1]]);
  await world.steam.hold.reached();
  app.cancelScan();
  await scan;

  const point = (await app.getHistory()).at(-1);
  assert.deepEqual([point?.total, Object.keys(point?.accounts ?? {})], [null, [IDS[0], IDS[2]]]);
  assert.equal((await rowOf(app, IDS[1])).total_value_usd, before.total_value_usd, "stays on screen");
});

test("only a missing target list means every account", () => {
  assert.equal(parseTargets(undefined), undefined);
  assert.equal(parseTargets(null), undefined);
  assert.deepEqual(parseTargets([IDS[0]]), [IDS[0]]);
  for (const bad of [IDS[0], [], [1], {}, [IDS[0], null]]) {
    assert.throws(() => parseTargets(bad), /Invalid account list/, JSON.stringify(bad));
  }
});
