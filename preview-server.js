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

function localFoodFallback(q) {
  const term = q.toLowerCase();
  if (term.includes("tilda") && term.includes("basmati") && term.includes("rice")) {
    return {
      products: [{
        product_name: "Pure Basmati Rice",
        brands: "Tilda",
        categories: "Rice dishes, Basmati rices",
        image_front_small_url: "https://images.openfoodfacts.org/images/products/501/115/788/8101/front_en.3.200.jpg",
        image_small_url: "https://images.openfoodfacts.org/images/products/501/115/788/8101/front_en.3.200.jpg",
        nutriments: {
          "energy-kcal_100g": 143,
          "energy-kcal_serving": 179,
          proteins_100g: 2.9,
          proteins_serving: 3.62,
          carbohydrates_100g: 28.2,
          carbohydrates_serving: 35.2,
          fat_100g: 1.9,
          fat_serving: 2.38,
          fiber_100g: 0.7,
          fiber_serving: 0.875
        }
      }],
      source: "local-fallback"
    };
  }
  return null;
}

function firstImage(product) {
  return product.image_front_small_url ||
    product.image_small_url ||
    product.image_front_url ||
    product.image_url ||
    product.image_front_thumb_url ||
    product.image_thumb_url ||
    "";
}

function categoryText(product) {
  if (product.categories) return product.categories;
  if (Array.isArray(product.categories_tags)) {
    return product.categories_tags
      .map((tag) => String(tag).replace(/^en:/, "").replace(/-/g, " "))
      .join(", ");
  }
  return "";
}

function normalizeProduct(product) {
  const nutriments = product.nutriments || {};
  return {
    product_name: product.product_name || product.product_name_en || product.generic_name || "Packaged food",
    brands: Array.isArray(product.brands) ? product.brands.join(", ") : product.brands || "",
    categories: categoryText(product),
    image_front_small_url: firstImage(product),
    image_small_url: firstImage(product),
    nutriments: {
      "energy-kcal_100g": nutriments["energy-kcal_100g"] || nutriments["energy-kcal"] || 0,
      "energy-kcal_serving": nutriments["energy-kcal_serving"] || 0,
      proteins_100g: nutriments.proteins_100g || 0,
      proteins_serving: nutriments.proteins_serving || 0,
      carbohydrates_100g: nutriments.carbohydrates_100g || 0,
      carbohydrates_serving: nutriments.carbohydrates_serving || 0,
      fat_100g: nutriments.fat_100g || 0,
      fat_serving: nutriments.fat_serving || 0,
      fiber_100g: nutriments.fiber_100g || nutriments.fibre_100g || 0,
      fiber_serving: nutriments.fiber_serving || nutriments.fibre_serving || 0,
    },
  };
}

function compactResults(data) {
  const products = (data.hits || data.products || [])
    .map(normalizeProduct)
    .filter((product) => product.product_name && product.product_name !== "Packaged food");
  products.sort((a, b) => {
    const score = (product) =>
      (product.image_front_small_url ? 4 : 0) +
      (product.nutriments["energy-kcal_100g"] || product.nutriments["energy-kcal_serving"] ? 3 : 0) +
      (product.brands ? 1 : 0) +
      (product.categories ? 1 : 0);
    return score(b) - score(a);
  });
  return { products, hits: products, source: "open-food-facts" };
}

async function foodSearch(reqUrl, res) {
  const q = (reqUrl.searchParams.get("q") || "").trim();
  if (!q) return send(res, 400, JSON.stringify({ hits: [] }));

  const headers = {
    "User-Agent": "NutriBloom/1.0 (local-preview@nutribloom.app)",
    Accept: "application/json",
  };
  const urls = [];
  const cleaned = q
    .replace(/\b(kids?|children|sticks?|pack|multipack|mini|snack)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const term of [...new Set([q, q.toLowerCase(), cleaned, cleaned.toLowerCase()].filter(Boolean))]) {
    const search = new URL("https://search.openfoodfacts.org/search");
    search.searchParams.set("q", term);
    search.searchParams.set("page_size", "8");
    urls.push(search);
  }
  const legacy = new URL("https://world.openfoodfacts.org/cgi/search.pl");
  legacy.searchParams.set("search_terms", q);
  legacy.searchParams.set("search_simple", "1");
  legacy.searchParams.set("action", "process");
  legacy.searchParams.set("json", "1");
  legacy.searchParams.set("page_size", "8");
  legacy.searchParams.set("fields", "product_name,brands,categories,image_front_small_url,image_small_url,nutriments");
  urls.push(legacy);

  for (const target of urls) {
    try {
      const response = await fetch(target, { headers });
      if (!response.ok) continue;
      const data = await response.json();
      const compact = compactResults(data);
      if (compact.products.length) return send(res, 200, JSON.stringify(compact));
    } catch (error) {}
  }
  const fallback = localFoodFallback(q);
  if (fallback) return send(res, 200, JSON.stringify(fallback));
  send(res, 502, JSON.stringify({ hits: [], error: "lookup_unavailable" }));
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
