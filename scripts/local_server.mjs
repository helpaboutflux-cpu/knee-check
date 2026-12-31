// Local Node runner for the Cloudflare Worker (used by scripts/qa_fallback.py and local checks).
// It imports the exact src/worker.js fetch handler and serves ./public as ASSETS, so the SSR HTML,
// /api/* JSON and weather fallbacks can be exercised without Cloudflare.
//   PORT=8791 OPEN_METEO_BASE=http://127.0.0.1:8799/forecast node scripts/local_server.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, "public");
const worker = (await import(path.join(ROOT, "src/worker.js"))).default;

const PORT = Number(process.env.PORT || 8791);
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
};

const env = {
  SITE_BASE: process.env.SITE_BASE || `http://127.0.0.1:${PORT}`,
  ASSETS: {
    async fetch(request) {
      const p = decodeURIComponent(new URL(request.url).pathname);
      const file = path.normalize(path.join(PUBLIC, p));
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return new Response("Not Found", { status: 404 });
      }
      const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
      return new Response(fs.readFileSync(file), { status: 200, headers: { "Content-Type": type } });
    },
  },
};
if (process.env.OPEN_METEO_BASE) env.OPEN_METEO_BASE = process.env.OPEN_METEO_BASE;
if (process.env.WEATHER_DISABLED) env.WEATHER_DISABLED = process.env.WEATHER_DISABLED;
if (process.env.GENRANK_API_KEY) env.GENRANK_API_KEY = process.env.GENRANK_API_KEY;

const server = http.createServer(async (req, res) => {
  try {
    const url = `http://127.0.0.1:${PORT}${req.url || "/"}`;
    const request = new Request(url, { method: req.method, headers: req.headers });
    const response = await worker.fetch(request, env, { waitUntil() {} });
    const headers = {};
    response.headers.forEach((v, k) => { headers[k] = v; });
    const buf = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, headers);
    res.end(buf);
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("local_server error: " + String((e && e.stack) || e));
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`local slope worker on http://127.0.0.1:${PORT}`));
