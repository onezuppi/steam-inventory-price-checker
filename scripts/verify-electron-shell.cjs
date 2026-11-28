// Runs the built app in Electron and proves that its protections work, not that code for them exists.
// Usage, after `npm run build`: electron scripts/verify-electron-shell.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { app, BrowserWindow, session } = require("electron");

const EXPECTED_CSP = {
  "default-src": "'none'",
  "script-src": "'self'",
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: https://*.steamstatic.com https://steamcdn-a.akamaihd.net",
  "font-src": "'self' data:",
  "connect-src": "'self'",
  "base-uri": "'none'",
  "form-action": "'none'",
};

// No network, arranged before any application code is loaded.
app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND");
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof first === "object" && first ? first.host : args[1];
  if (typeof host === "string") {
    process.nextTick(() => this.destroy(new Error(`network is off in this check: ${host}`)));
    return this;
  }
  return connect.apply(this, args);
};
globalThis.fetch = async (url) => {
  throw new Error(`network is off in this check: ${url}`);
};
app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, done) =>
    done({ cancel: true }),
  );
});

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "sipc-shell-"));
app.setPath("userData", path.join(scratch, "profile"));
// Makes the app load its built page instead of the dev server.
Object.defineProperty(app, "isPackaged", { value: true });

const finish = (code, message) => {
  console.log(message);
  try {
    fs.rmSync(scratch, { recursive: true, force: true });
  } catch {
    // Chromium still holds its cache files; the system cleans the temp directory.
  }
  app.exit(code);
};
setTimeout(() => finish(1, "FAILED: the check timed out"), 40_000);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs `action` in the page and resolves to the violated directive, or "none". */
const violationOf = (page, action) =>
  page.executeJavaScript(`new Promise((resolve) => {
    addEventListener("securitypolicyviolation", (e) => resolve(e.effectiveDirective), { once: true });
    ${action};
    setTimeout(() => resolve("none"), 1500);
  })`);

const checkContentPolicy = async (page) => {
  const policy = await page.executeJavaScript(
    "document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')?.content ?? ''",
  );
  const directives = Object.fromEntries(
    policy.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values.join(" ")];
    }),
  );
  assert.deepEqual(directives, EXPECTED_CSP, "the policy of the built page");

  const inline = 'const s = document.createElement("script"); s.textContent = "window.hit = 1"; document.head.append(s)';
  assert.match(await violationOf(page, inline), /^script-src/, "inline script");
  assert.equal(await page.executeJavaScript("window.hit === undefined"), true, "the inline script did not run");
  assert.equal(await violationOf(page, 'new Image().src = "https://example.invalid/a.png"'), "img-src");
  assert.equal(await violationOf(page, 'fetch("https://example.invalid/").catch(() => {})'), "connect-src");
  const base = 'const b = document.createElement("base"); b.href = "https://example.invalid/"; document.head.append(b)';
  assert.equal(await violationOf(page, base), "base-uri");
  assert.equal(await violationOf(page, 'new Image().src = "https://avatars.fastly.steamstatic.com/a.jpg"'), "none");
};

/** A local page needs no network, so only the app's own lock can keep the window away from it. */
const checkNavigation = async (page) => {
  const elsewhere = path.join(scratch, "elsewhere.html");
  fs.writeFileSync(elsewhere, "<!doctype html><title>elsewhere</title>");
  const target = JSON.stringify(pathToFileURL(elsewhere).href);
  const home = page.getURL();

  await page.executeJavaScript(`window.open(${target}); true`, true);
  await pause(1500);
  assert.equal(BrowserWindow.getAllWindows().length, 1, "window.open must not create a window");

  await page.executeJavaScript(`setTimeout(() => { location.href = ${target}; }, 0); true`);
  await pause(1500);
  assert.equal(page.getURL(), home, "the window must not leave the application page");
};

/** The page looks the same without a sandbox, so the operating system is asked about the process. */
const checkSandbox = (page) => {
  const renderer = app.getAppMetrics().find((metric) => metric.pid === page.getOSProcessId());
  assert.equal(renderer?.sandboxed, true, "the renderer process runs in the sandbox");
};

const check = async (page) => {
  await pause(1000);
  checkSandbox(page);
  assert.equal(await page.executeJavaScript("!!document.querySelector('.shell .big')"), true, "the app rendered");
  const bridge = "[typeof require, typeof process, typeof window.electronAPI?.getSnapshot].join()";
  assert.equal(await page.executeJavaScript(bridge), "undefined,undefined,function", "isolation and preload");
  await checkContentPolicy(page);
  await checkNavigation(page);
};

app.once("browser-window-created", (_event, window) => {
  window.webContents.once("did-finish-load", () => {
    check(window.webContents).then(
      () => finish(0, "Electron shell verified: render, sandbox, preload, CSP, navigation, new windows"),
      (error) => finish(1, `FAILED: ${error.message}`),
    );
  });
});

require(path.join(__dirname, "..", require("../package.json").main));
