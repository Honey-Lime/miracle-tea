const { categories } = require("../services/catalog");
const express = require("express");
const Product = require("../models/Product");
const { getProductPath } = require("../utils/seo");

const router = express.Router();
const SITE_URL = "https://www.xn--80ahqsxxd.xn--p1ai";

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

router.get("/sitemap.xml", async (req, res, next) => {
  try {
    const products = await Product.find()
      .select("_id name tags updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    const articles = await require("../models/Blog").Article.find({live: {$ne:null}}).select("live.slug modified").lean();
    const urls = [
      { path: "/blog", changefreq: "weekly", priority: "0.8" },
      ...articles.map(a => ({path: "/blog/"+a.live.slug, lastmod:a.modified.toISOString(), changefreq:"monthly",priority:"0.7"})),
      { path: "/", changefreq: "weekly", priority: "1.0" },
      { path: "/catalog", changefreq: "daily", priority: "0.9" },
      { path: "/about", changefreq: "monthly", priority: "0.5" },
      ...categories(products).map(({ path }) => ({ path, changefreq: "daily", priority: "0.8" })),
      ...products.map((product) => ({
        path: getProductPath(product),
        lastmod: product.updatedAt?.toISOString().slice(0, 10),
        changefreq: "weekly",
        priority: "0.8",
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    ({ path, lastmod, changefreq, priority }) => `  <url>
    <loc>${escapeXml(`${SITE_URL}${path}`)}</loc>
    ${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>`;

    res.set({
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-cache",
    });
    res.send(xml);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
