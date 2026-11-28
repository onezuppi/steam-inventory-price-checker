// Findings 2, 3, 7, 9 and 10 of the external review: nothing doubtful is taken as an answer.
import assert from "node:assert/strict";
import test from "node:test";
import { createSteamHttp } from "../electron/steam/httpClient";
import { createTestBackend } from "./support/backend";
import { IDS } from "./support/fakeSteam";
import { createWorld, rowOf, World } from "./support/harness";

type Intercept = (url: string) => Response | null;

const bootWith = (world: World, intercept: Intercept) =>
  createTestBackend({
    dir: world.dir,
    now: () => world.clock.now,
    sleep: async (ms) => void (world.clock.now += ms),
    fetch: async (input, init) => intercept(String(input)) ?? world.steam.fetch(input, init),
  });
const inventoryAnswers = (body: unknown): Intercept => (url) =>
  url.includes("/inventory/") ? new Response(JSON.stringify(body)) : null;
const asset = { classid: "9", instanceid: "0", amount: "1" };

for (const [label, body] of [
  ["an asset without a description", { success: 1, total_inventory_count: 1, assets: [asset] }],
  ["a bare success", { success: 1 }],
  ["a count without assets", { success: 1, total_inventory_count: 3 }],
  ["a description without a name", { success: 1, assets: [asset], descriptions: [{ ...asset }] }],
] as const) {
  test(`2: ${label} is a failure, not an empty inventory`, async () => {
    const world = await createWorld();
    await world.boot().scan([IDS[0]]);
    const app = bootWith(world, inventoryAnswers(body));
    await app.scan([IDS[0]]);

    const row = await rowOf(app, IDS[0]);
    assert.deepEqual([row.total_value_usd, row.ok], [100, false]);
    assert.match(row.error ?? "", /incomplete inventory answer/);
    assert.equal((await app.getHistory()).length, 1);
  });
}

test("2: a confirmed empty inventory is a real zero", async () => {
  const world = await createWorld();
  const app = bootWith(world, inventoryAnswers({ success: 1, total_inventory_count: 0 }));
  await app.scan([IDS[0]]);
  assert.deepEqual((await app.getHistory()).at(-1)?.accounts, { [IDS[0]]: 0 });
});

test("2: fewer assets than Steam counted gives a lower bound that is not recorded", async () => {
  const world = await createWorld();
  const page = {
    success: 1,
    total_inventory_count: 5,
    assets: [asset],
    descriptions: [{ ...asset, market_hash_name: "Case A", marketable: 1 }],
  };
  const app = bootWith(world, inventoryAnswers(page));
  await app.scan([IDS[0]]);
  const row = await rowOf(app, IDS[0]);
  assert.deepEqual([row.total_value_usd, row.complete], [100, false]);
  assert.match(row.error ?? "", /5 items but sent 1/);
  assert.deepEqual(await app.getHistory(), []);
});

const priceAnswers = (status: number, body: string, calls: string[]): Intercept => (url) =>
  url.includes("priceoverview") ? (calls.push(url), new Response(body, { status })) : null;

for (const [status, body] of [[503, '{"success":false}'], [500, '{"success":false}'], [200, '{"success":false}']] as const) {
  test(`3: HTTP ${status} ${body} is not remembered as "no price"`, async () => {
    const world = await createWorld();
    const calls: string[] = [];
    const app = bootWith(world, priceAnswers(status, body, calls));
    await app.scan([IDS[0]]);
    const row = await rowOf(app, IDS[0]);
    assert.deepEqual([row.complete, row.ok], [false, false]);
    assert.deepEqual(await app.getHistory(), []);
    const before = calls.length;
    await app.scan([IDS[0]]);
    assert.ok(calls.length > before, "the next scan asks again");
  });
}

test("3: an unsellable item that Steam does not list has no price; an outage is still a failure", async () => {
  for (const [status, complete] of [[500, true], [503, false]] as const) {
    const world = await createWorld();
    world.steam.unmarketable.add("Case A");
    const app = bootWith(world, priceAnswers(status, '{"success":false}', []));
    await app.scan([IDS[0]]);
    assert.equal((await rowOf(app, IDS[0])).complete, complete, `HTTP ${status}`);
  }
});

test("7: a request already waiting for its slot also honours a later Retry-After", async () => {
  let now = 0;
  const timers: { at: number; wake: () => void }[] = [];
  const sentAt: number[] = [];
  let answered = 0;
  const http = createSteamHttp({
    now: () => now,
    sleep: (ms) => new Promise<void>((wake) => timers.push({ at: now + ms, wake })),
    fetch: async () => {
      sentAt.push(now);
      answered += 1;
      return answered === 1
        ? new Response("null", { status: 429, headers: { "Retry-After": "90" } })
        : new Response("{}");
    },
  });
  const done = Promise.all([http.getJson("https://a"), http.getText("https://b", "text/xml")]);
  for (let step = 0; step < 50 && sentAt.length < 3; step += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    timers.sort((a, b) => a.at - b.at);
    const next = timers.shift();
    if (next) {
      now = Math.max(now, next.at);
      next.wake();
    }
  }
  await done;
  assert.ok(sentAt.slice(1).every((at) => at >= 90_000), `sent at ${sentAt.join(", ")}`);
});

test("9: a history entry with an unreadable date goes through recovery with a backup", async () => {
  const world = await createWorld();
  const entry = { total: 1, items: 1, accounts: { [IDS[0]]: 1 } };
  await world.write(
    "scan_history.json",
    JSON.stringify([{ ts: "not-a-date", ...entry }, { ts: "2025-12-01T00:00:00.000Z", ...entry }]),
  );
  const app = world.boot();
  assert.deepEqual((await app.getHistory()).map((point) => point.ts), ["2025-12-01T00:00:00.000Z"]);
  assert.ok((await app.getNotices()).some((notice) => notice.includes("partly damaged")));
  assert.ok((await world.files()).some((file) => file.startsWith("scan_history.json.corrupt-")));
});

test("10: a numeric SteamID64 is never used rounded, and the file is not rewritten", async () => {
  const world = await createWorld([]);
  const original = `[{"nickname":"n","id64":76561198000000001},{"nickname":"ok","id64":"${IDS[1]}"}]`;
  await world.write("accounts.json", original);
  const app = world.boot();

  assert.deepEqual((await app.getAccounts()).map((account) => account.id64), [IDS[1]]);
  assert.ok((await app.getNotices()).some((notice) => notice.includes("in quotes")));
  await assert.rejects(app.addAccount({ nickname: "new", id64: IDS[2] }), /in quotes/);
  await assert.rejects(app.deleteAccount(IDS[1]), /in quotes/);
  assert.equal(await world.read("accounts.json"), original);
  await assert.rejects(app.addAccount({ nickname: "num", id64: 76561198000000003 }), /in quotes|SteamID64/);
});
