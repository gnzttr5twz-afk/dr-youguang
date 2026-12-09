import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handle } from "./handler.mjs";

loadEnv(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.env"));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const port = Number(process.env.PORT || 8787);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".webmanifest": "application/manifest+json",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    await handle(req, res);
    return;
  }
  if (!existsSync(root)) {
    res.statusCode = 500;
    res.end("dist/ is missing. Run npm run build.");
    return;
  }
  const rel = decodeURIComponent(url.pathname);
  const full = path.normalize(path.join(root, rel));
  if (!full.startsWith(root)) {
    res.statusCode = 403;
    res.end("forbidden");
    return;
  }
  let file = full;
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (path.extname(rel)) {
      res.statusCode = 404;
      res.end("not found");
      return;
    }
    file = path.join(root, "index.html");
  }
  const type = mime[path.extname(file)] || "application/octet-stream";
  res.setHeader("content-type", type);
  res.setHeader("x-content-type-options", "nosniff");
  if (file.endsWith("index.html")) res.setHeader("cache-control", "no-cache");
  createReadStream(file).pipe(res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Dr. 有光 listening on http://0.0.0.0:${port}`);
});

function loadEnv(file) {
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] == null) process.env[key] = value;
  }
}
