import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(projectRoot, "dist");
const indexPath = path.join(distDir, "index.html");
const html = await readFile(indexPath, "utf8");
const assetReferences = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((reference) => reference.startsWith("./assets/"));

if (!assetReferences.length) {
  throw new Error("No relative production assets found in dist/index.html");
}

for (const reference of assetReferences) {
  if (reference.startsWith("/")) {
    throw new Error(`Production asset must be relative: ${reference}`);
  }

  const assetPath = fileURLToPath(new URL(reference, pathToFileURL(indexPath)));
  await access(assetPath);
}

console.log(`Production build assets verified: ${assetReferences.length}`);
