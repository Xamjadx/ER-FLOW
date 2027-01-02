import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

// Explicit allowlist of public client files/directories served by Cloud Run
const ALLOWED_ROOT_FILES = new Set(["index.html", "privacy.html", "mobile-auth.html", "firebase-applet-config.json", "manifest.json", "sw.js", "robots.txt", "sitemap.xml"]);
const ALLOWED_PREFIXES = ["css/", "js/", "assets/", ".well-known/"];

function isAllowed(relPath) {
  if (ALLOWED_ROOT_FILES.has(relPath)) return true;
  return ALLOWED_PREFIXES.some((prefix) => relPath.startsWith(prefix));
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const cleanRel = (urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, ""));
  const normalized = path.posix.normalize(cleanRel);

  if (normalized.startsWith("..") || !isAllowed(normalized)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const absPath = path.join(__dirname, normalized);
  fs.readFile(absPath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(absPath).toLowerCase();
    const contentType = path.basename(absPath) === "apple-app-site-association"
      ? "application/json; charset=utf-8"
      : (MIME_TYPES[ext] || "application/octet-stream");
    res.writeHead(200, {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache"
    });
    res.end(data);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`ER-Flow Triage listening on http://0.0.0.0:${PORT}`);
});
