const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const path = require("node:path");
const Product = require("../src/models/Product");
const { Article } = require("../src/models/Blog");
const { categories } = require("../src/services/catalog");
const { getProductPath } = require("../src/utils/seo");

test("catalog, legacy links, product HTML, sitemap and shared template", async t => {
  const product = { _id: "a".repeat(24), name: "Пуэр <test>", description: "</script>",
    price: 250, remains: 100, tags: ["Пуэр", "Китай", "Новый & тег"], images: [] };
  const products = [product, { ...product, name: "Ассам", _id: "b".repeat(24), tags: ["Индия"] }];
  const query = value => ({ select() { return this; }, sort() { return this; }, lean: async () => value });
  t.mock.method(Product, "find", () => query(products));
  t.mock.method(Product, "findById", id => query(products.find(p => p._id === id)));
  t.mock.method(Article, "find", () => query([]));
  const app = express();
  app.get("/index.html", (req, res) => res.sendFile(path.resolve(__dirname, "../../frontend/index.html")));
  app.use(require("../src/routes/storefront"));
  app.use("/api", require("../src/routes/seoRoutes"));
  const server = app.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const previous = process.env.BLOG_TEMPLATE;
  process.env.BLOG_TEMPLATE = base + "/index.html";
  t.after(() => {
    server.close();
    if (previous === undefined) delete process.env.BLOG_TEMPLATE;
    else process.env.BLOG_TEMPLATE = previous;
  });
  async function get(url, status = 200) {
    const response = await fetch(base + url, { redirect: "manual" });
    assert.equal(response.status, status, url);
    return response;
  }
  const sitemap = await (await get("/api/sitemap.xml")).text();
  const catalog = await (await get("/catalog")).text();
  const { pages } = await (await get("/api/storefront")).json();
  assert.equal(pages.length, 5);
  for (const { path, seo } of pages) {
    const html = await (await get(path)).text();
    assert(html.includes("<title>" + seo.title.replace("&", "&amp;") + "</title>"));
    assert(html.includes(path + '">'));
    assert.equal(html.match(/rel="canonical"/g).length, 1);
    assert.equal(html.match(/<h1>/g).length, 1);
    assert(sitemap.includes(path + "</loc>"));
    assert(catalog.includes('href="' + path + '"'));
    assert.match(html, /BreadcrumbList/);
  }
  const puer = await (await get("/catalog/puer")).text();
  assert(!puer.split("</main>")[0].includes("Ассам"));
  assert(puer.includes("Пуэр &lt;test&gt;"));
  assert(puer.includes(getProductPath(product)));
  const old = await get("/catalog?tag=Пуэр&utm_source=tea", 301);
  assert.equal(old.headers.get("location"), "/catalog/puer?utm_source=tea");
  await get("/catalog/unknown", 404);
  await get("/tea/wrong", 404);
  await get("/product/" + product._id, 301);
  const detail = await (await get(getProductPath(product))).text();
  const initial = html => JSON.parse(html.match(/id="storefront-data">([^<]+)<\/script>/)[1]);
  assert.deepEqual(initial(detail), await (await get("/api/storefront/" + product._id)).json());
  assert.deepEqual(initial(catalog), await (await get("/api/storefront")).json());
  assert.deepEqual(initial(puer).products, [product]);
  assert.match(detail, /"@type":"Product"/);
  assert(!detail.includes('"</script>"'));
  assert.match(detail, /href="\/catalog\/puer"/);
  await get("/about");
  const blog = await require("../src/services/blogRender").documentHtml({seo: pages[0].seo, html: "<h1>Про чай</h1>"});
  assert.match(blog, /data-blog=/);
  assert.equal(blog.match(/<h1>/g).length, 1);
});

test("current tags and transliteration collisions have distinct paths", () => {
  const tags = ["Ароматизированный", "Без кофеина", "Зелёный", "Индия", "Кения", "Китай",
    "Красный", "Пуэр", "Россия", "Травяной", "Улун", "Чёрный", "Шри-Ланка", "puer", "Пуер"];
  const paths = categories([{ tags }]).map(item => item.path);
  assert.equal(new Set(paths).size, tags.length);
});
