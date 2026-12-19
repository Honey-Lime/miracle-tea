const router = require("express").Router();
const Product = require("../models/Product");
const { catalog, categories, category, catalogSeo } = require("../services/catalog");
const productSeo = require("../services/productSeo");
const { e, renderDocument } = require("../services/seoDocument");
const { getProductPath } = require("../utils/seo");

const asyncRoute = handler => (req, res, next) => handler(req, res).catch(next);
const link = (path, name) => `<a href="${e(path)}">${e(name)}</a>`;
const price = p => `${e(p.price)} ₽ за ${p.unit === "pieces" ? "шт." : "100 г"}`;
const allProducts = () => Product.find().select("-sku -cost").lean();
const findProduct = id => /^[a-f0-9]{24}$/i.test(id)
  ? Product.findById(id).select("-sku -cost").lean() : null;

function missing(res) {
  res.status(404).set("X-Robots-Tag", "noindex").send(
    '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Страница не найдена</title><h1>Страница не найдена</h1><a href="/catalog">Каталог чая</a></html>');
}

router.get("/about", asyncRoute(async (req, res) => {
  const seo = {
    title: "О компании Чудо чай | Чай из Воронежа с доставкой по России",
    description: "Чудо чай — молодая компания из Воронежа. Отбираем чай, который пьем сами, сохраняем честные цены и доставляем заказы по всей России.",
    canonicalPath: "/about",
  };
  res.send(await renderDocument({ seo }, `<main class="container"><h1>О нас</h1>
    <p>Мы находимся в Воронеже и отправляем заказы с чаем покупателям по всей России.</p>
    <p>Упаковываем заказы сами. Стоимость доставки рассчитывается отдельно при оформлении заказа.</p>
    <a href="/catalog">Каталог чая</a></main>`));
}));

function catalogData(products, list = products) {
  const pages = [catalog, ...categories(products)].map(item => ({ ...item, seo: catalogSeo(item) }));
  return { products: list, pages };
}
function productData(product) {
  return { ...product, seo: productSeo(product),
    categoryPaths: (product.tags || []).map(tag => category(tag).path) };
}
function initialData(data) {
  return `<script type="application/json" id="storefront-data">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

router.get("/api/storefront", asyncRoute(async (req, res) => {
  res.json(catalogData(await allProducts()));
}));

router.get("/api/storefront/:id", asyncRoute(async (req, res) => {
  const product = await findProduct(req.params.id);
  if (!product) return res.status(404).json({ message: "Товар не найден" });
  res.json(productData(product));
}));

function redirect(req, res, path) {
  const params = new URLSearchParams(req.originalUrl.split("?").slice(1).join("?"));
  params.delete("tag");
  return res.redirect(301, path + (params.size ? "?" + params : ""));
}

router.get(["/catalog", "/catalog/:slug"], asyncRoute(async (req, res) => {
  const products = await allProducts();
  const tags = categories(products);
  const item = req.params.slug ? tags.find(t => t.path === "/catalog/" + req.params.slug) : catalog;
  if (!item) return missing(res);
  if (req.query.tag !== undefined || req.path !== item.path) {
    const target = tags.find(t => t.tag === req.query.tag);
    return redirect(req, res, target?.path || item.path);
  }
  const list = products.filter(p => !item.tag || p.tags?.includes(item.tag));
  const html = `<main class="container">
    <nav>${link("/", "Главная")} / ${link("/catalog", "Каталог")}</nav>
    <h1>${e(item.name)}</h1><p>${e(item.intro)} Доставка по всей России.</p>
    <nav>${tags.map(t => link(t.path, t.tag)).join(" · ")}</nav>
    <ul>${list.map(p => `<li>${link(getProductPath(p), p.name)} — ${price(p)}</li>`).join("")}</ul>
    </main>`;
  res.send(await renderDocument({ seo: catalogSeo(item) }, html, initialData(catalogData(products, list))));
}));

router.get(["/tea/:slug", "/product/:slug"], asyncRoute(async (req, res) => {
  const id = req.params.slug.match(/[a-f0-9]{24}$/i)?.[0];
  const product = await findProduct(id);
  if (!product) return missing(res);
  const seo = productSeo(product);
  if (req.path !== seo.canonicalPath) return redirect(req, res, seo.canonicalPath);
  const html = `<main class="container">
    <nav>${link("/", "Главная")} / ${link("/catalog", "Каталог")}</nav>
    <h1>${e(product.name)}</h1><p>${e(product.description)}</p>
    <p>${price(product)} · ${product.remains > 0 ? "В наличии" : "Нет в наличии"}</p>
    <nav>${categories([product]).map(t => link(t.path, t.tag)).join(" · ")}</nav></main>`;
  res.send(await renderDocument({ seo }, html, initialData(productData(product))));
}));

router.get(/^\/(catalog|tea|product)(\/|$)/, (req, res) => missing(res));
module.exports = router;
