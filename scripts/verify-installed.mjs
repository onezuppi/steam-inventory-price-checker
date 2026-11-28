// Installs the built installer, starts the installed app, checks its window and uninstalls it.
// It replaces whatever copy of the app is installed, so it runs on a CI machine only.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

if (!process.env.CI) {
  throw new Error("This check installs and uninstalls the app. Run it on a CI machine only.");
}

const PORT = 9351;
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const installer = path.resolve("release", `steam-inventory-price-checker-${version}-setup.exe`);
const installDir = path.join(process.env.LOCALAPPDATA, "Programs", "steam-inventory-price-checker");
const exe = path.join(installDir, "Steam Inventory Price Checker.exe");
const uninstaller = path.join(installDir, "Uninstall Steam Inventory Price Checker.exe");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const until = async (label, task) => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const result = await task().catch(() => null);
    if (result) {
      return result;
    }
    await wait(1000);
  }
  throw new Error(`Timed out: ${label}`);
};

const connect = async (url) => {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const pending = new Map();
  const errors = [];
  let nextId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      pending.get(message.id)?.(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      errors.push(JSON.stringify(message.params).slice(0, 300));
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errors.push(message.params.entry.text);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      nextId += 1;
      pending.set(nextId, resolve);
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });
  return { send, errors, close: () => socket.close() };
};

const checkWindow = async () => {
  const profile = mkdtempSync(path.join(tmpdir(), "installed-check-"));
  const app = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`], { stdio: "ignore" });
  try {
    const page = await until("the app window", async () => {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      return targets.find((target) => target.type === "page");
    });
    const { send, errors, close } = await connect(page.webSocketDebuggerUrl);
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Page.enable");
    await send("Page.reload");
    const evaluate = async (expression) =>
      (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
    await until("the first screen", () => evaluate(`document.body.innerText.includes("Add account")`));
    const accounts = await evaluate("window.electronAPI.getSnapshot().then((s) => s.accounts.length)");
    await wait(3000);
    close();
    if (accounts !== 0) {
      throw new Error(`Expected an empty account list on a new profile, got ${accounts}`);
    }
    if (errors.length) {
      throw new Error(`The window logged errors:\n${errors.join("\n")}`);
    }
  } finally {
    execFileSync("taskkill", ["/F", "/T", "/PID", String(app.pid)], { stdio: "ignore" });
  }
};

execFileSync(installer, ["/S"], { timeout: 300_000 });
if (!existsSync(exe)) {
  throw new Error(`The installer did not create ${exe}`);
}
await checkWindow();
await wait(3000);
// The uninstaller hands over to a copy of itself and returns at once.
execFileSync(uninstaller, ["/S"], { timeout: 300_000 });
await until("the uninstall", async () => !existsSync(exe));
console.log(`Installed app ${version} verified: install, first screen, uninstall`);
