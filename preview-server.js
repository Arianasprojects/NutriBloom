const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4175);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

async function foodSearch(reqUrl, res) {
  const q = reqUrl.searchParams.get("q") || "";
  if (!q.trim()) return send(res, 400, JSON.stringify({ hits: [] }));

  const target = new URL("https://search.openfoodfacts.org/search");
  target.searchParams.set("q", q);
  target.searchParams.set("page_size", "6");

  try {
    const response = await fetch(target, {
      headers: {
        "User-Agent": "NutriBloom/1.0 (local-preview@nutribloom.app)",
        Accept: "application/json",
      },
    });
    if (!response.ok) throw new Error(`Open Food Facts ${response.status}`);
    const data = await response.json();
    send(res, 200, JSON.stringify(data));
  } catch (error) {
    send(res, 502, JSON.stringify({ hits: [], error: "lookup_unavailable" }));
  }
}

function staticFile(reqUrl, res) {
  let pathname = decodeURIComponent(reqUrl.pathname);
  if (pathname === "/") pathname = "/index.html";
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(ROOT)) return send(res, 403, "Forbidden", "text/plain");
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, "Not found", "text/plain");
    send(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream");
  });
}

http
  .createServer((req, res) => {
    const reqUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (reqUrl.pathname === "/api/food-search") return foodSearch(reqUrl, res);
    staticFile(reqUrl, res);
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log(`NutriBloom preview running at http://127.0.0.1:${PORT}/`);
  });
