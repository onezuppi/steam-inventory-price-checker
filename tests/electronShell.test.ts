import assert from "node:assert/strict";
import test from "node:test";
import { isAppUrl } from "../electron/security";
import { isValidSteamId64 } from "../shared/steamId";

test("only the application page may be navigated to", () => {
  const dev = "http://localhost:5173";
  assert.equal(isAppUrl("http://localhost:5173/?reload=1", dev), true);
  assert.equal(isAppUrl("http://localhost:5174/", dev), false);
  assert.equal(isAppUrl("https://example.com/", dev), false);

  const file = "file:///C:/app/dist/index.html";
  assert.equal(isAppUrl("file:///C:/app/dist/index.html#top", file), true);
  assert.equal(isAppUrl("file:///C:/other.html", file), false);
  assert.equal(isAppUrl("https://example.com/C:/app/dist/index.html", file), false);
  assert.equal(isAppUrl("not a url", file), false);
});

test("SteamID64 range boundaries", () => {
  assert.equal(isValidSteamId64("76561197960265728"), true);
  assert.equal(isValidSteamId64("76561202255233023"), true);
  assert.equal(isValidSteamId64("76561197960265727"), false);
  assert.equal(isValidSteamId64("76561202255233024"), false);
  assert.equal(isValidSteamId64(" 76561198000000001"), false);
});
