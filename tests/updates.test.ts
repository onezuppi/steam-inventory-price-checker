// Auto-update: nothing installs without the user, nothing interrupts a scan, failures stay quiet.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { createUpdates, UpdaterPort } from "../electron/updates/controller";
import type { UpdateState } from "../shared/types";
import { updateView } from "../src/lib/updateView";

const fakeUpdater = () => {
  const calls: string[] = [];
  const emitter = new EventEmitter();
  const outcome = { check: () => Promise.resolve(), download: () => Promise.resolve() };
  const port = Object.assign(emitter, {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    allowPrerelease: true,
    allowDowngrade: true,
    disableWebInstaller: false,
    checkForUpdates: () => (calls.push("check"), outcome.check()),
    downloadUpdate: () => (calls.push("download"), outcome.download()),
    quitAndInstall: (silent: boolean, runAfter: boolean) => void calls.push(`install ${silent} ${runAfter}`),
  }) satisfies UpdaterPort;
  return { port, calls, outcome };
};

const setUp = (isPackaged = true) => {
  const updater = fakeUpdater();
  const scan = { running: false };
  const states: UpdateState[] = [];
  let loads = 0;
  const updates = createUpdates({
    load: isPackaged ? () => ((loads += 1), updater.port) : null,
    isScanning: () => scan.running,
    log: () => {},
    onState: (state) => states.push(state),
  });
  return { ...updater, scan, states, updates, loads: () => loads };
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("an unpackaged run never loads the updater", async () => {
  const { updates, loads, calls } = setUp(false);
  await updates.check();
  assert.throws(() => updates.download());
  assert.throws(() => updates.install());
  assert.deepEqual([loads(), calls, updates.state()], [0, [], { status: "none" }]);
});

test("before checking, the updater may neither download nor install on its own", async () => {
  const { updates, port } = setUp();
  await updates.check();
  assert.deepEqual(
    [port.autoDownload, port.autoInstallOnAppQuit, port.allowPrerelease, port.allowDowngrade],
    [false, false, false, false],
  );
});

test("a failed check is quiet: no state, no throw", async () => {
  const { updates, port, outcome, states } = setUp();
  outcome.check = () => {
    port.emit("error", new Error("offline"));
    return Promise.reject(new Error("offline"));
  };
  await updates.check();
  port.emit("error", new Error("late error"));
  assert.deepEqual([states, updates.state()], [[], { status: "none" }]);
});

test("a broken updater module is quiet too", async () => {
  const updates = createUpdates({
    load: () => {
      throw new Error("missing");
    },
    isScanning: () => false,
    log: () => {},
    onState: () => {},
  });
  await updates.check();
  assert.deepEqual(updates.state(), { status: "none" });
});

test("download and install each need the user, in that order", async () => {
  const { updates, port, calls } = setUp();
  await updates.check();
  port.emit("update-available", { version: "9.0.0" });
  assert.deepEqual([updates.state(), calls], [{ status: "available", version: "9.0.0" }, ["check"]]);
  assert.throws(() => updates.install(), /not ready/);

  updates.download();
  assert.equal(updates.state().status, "downloading");
  port.emit("update-downloaded", { version: "9.0.0" });
  await settle();
  assert.deepEqual([updates.state().status, calls], ["ready", ["check", "download"]]);

  updates.install();
  assert.deepEqual(calls.at(-1), "install false true");
  assert.equal(updates.isInstalling(), true);
});

test("installing is refused while a scan runs", async () => {
  const { updates, port, calls, scan } = setUp();
  await updates.check();
  port.emit("update-available", { version: "9.0.0" });
  updates.download();
  scan.running = true;
  port.emit("update-downloaded", { version: "9.0.0" });
  assert.throws(() => updates.install(), /scan/);
  assert.deepEqual([calls.some((call) => call.startsWith("install")), updates.isInstalling()], [false, false]);
});

test("a failed download can be tried again, and a failed install releases scanning", async () => {
  const { updates, port, outcome } = setUp();
  await updates.check();
  port.emit("update-available", { version: "9.0.0" });
  outcome.download = () => Promise.reject(new Error("checksum mismatch"));
  updates.download();
  await settle();
  assert.deepEqual(updates.state(), { status: "available", version: "9.0.0", failed: true });

  outcome.download = () => Promise.resolve();
  updates.download();
  port.emit("update-downloaded", { version: "9.0.0" });
  updates.install();
  port.emit("error", new Error("installer did not start"));
  assert.deepEqual([updates.isInstalling(), updates.state()], [false, { status: "ready", version: "9.0.0", failed: true }]);
});

test("the window offers one action at a time and holds the install during scans", () => {
  assert.equal(updateView({ status: "none" }, false), null);
  const available = updateView({ status: "available", version: "9.0.0" }, true);
  assert.deepEqual([available?.action, available?.disabled], ["download", false]);
  assert.equal(updateView({ status: "downloading", version: "9.0.0" }, false)?.action, null);
  const busy = updateView({ status: "ready", version: "9.0.0" }, true);
  assert.deepEqual([busy?.action, busy?.disabled], ["install", true]);
  assert.match(busy?.text ?? "", /after the scan/i);
  assert.equal(updateView({ status: "ready", version: "9.0.0" }, false)?.disabled, false);
  assert.match(updateView({ status: "available", version: "9.0.0", failed: true }, false)?.text ?? "", /download failed/i);
});
