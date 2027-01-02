import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(mobileDir, "..");
const wwwDir = path.join(mobileDir, "www");

const ROOT_FILES = [
  "index.html",
  "privacy.html",
  "manifest.json",
  "firebase-applet-config.json"
];
const ROOT_DIRS = ["css", "js", "assets"];

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

for (const file of ROOT_FILES) {
  const src = path.join(repoRoot, file);
  const dst = path.join(wwwDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
  }
}

for (const dir of ROOT_DIRS) {
  const src = path.join(repoRoot, dir);
  const dst = path.join(wwwDir, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dst, { recursive: true });
  }
}

console.log(`Synced web bundle from ${repoRoot} -> ${wwwDir}`);
