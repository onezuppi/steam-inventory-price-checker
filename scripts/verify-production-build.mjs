import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readProjectFile = (file) => readFile(path.join(projectRoot, file), "utf8");

const indexPath = path.join(projectRoot, "dist", "index.html");
const html = await readFile(indexPath, "utf8");
const assetReferences = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((reference) => reference.startsWith("./assets/"));

if (!assetReferences.length) {
  throw new Error("No relative production assets found in dist/index.html");
}
for (const reference of assetReferences) {
  await access(fileURLToPath(new URL(reference, pathToFileURL(indexPath))));
}
if (/(?:src|href)="\/assets\//.test(html)) {
  throw new Error("Production assets must be relative");
}
if (!html.includes('http-equiv="Content-Security-Policy"')) {
  throw new Error("dist/index.html has no Content-Security-Policy");
}

const { main } = JSON.parse(await readProjectFile("package.json"));
await access(path.join(projectRoot, main));

// The preload script is sandboxed, so it can require nothing but Electron.
const preload = await readProjectFile(path.join(path.dirname(main), "preload.js"));
const foreignImports = [...preload.matchAll(/require\("([^"]+)"\)/g)]
  .map((match) => match[1])
  .filter((name) => name !== "electron");
if (foreignImports.length) {
  throw new Error(`The sandboxed preload must not require: ${foreignImports.join(", ")}`);
}

console.log(`Production build verified: ${assetReferences.length} assets, CSP, main and preload`);
