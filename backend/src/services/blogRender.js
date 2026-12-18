const { Article } = require("../models/Blog");
const Product = require("../models/Product");
const { getProductPath } = require("../utils/seo");
const { getSamplerSizeGrams } = require("./samplerService");
const { topics } = require("./blogContent");
const site = "https://www.xn--80ahqsxxd.xn--p1ai";
const e = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const date = (d) =>
  d.toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" });
const link = (a) => `<a href="/blog/${a.slug}">${e(a.title)}</a>`;
const img = (url, alt, lazy = true) =>
  url
    ? `<img width="1200" height="675" ${lazy ? 'loading="lazy"' : ""} src="${e(url)}" alt="${e(alt)}">`
    : "";
const missing = {
  status: 404,
  html: '<h1>Страница не найдена</h1><a href="/blog">Про чай</a>',
  seo: {
    title: "Страница не найдена",
    description: "Про чай",
    canonicalPath: "/blog",
    noIndex: true,
  },
};
function crumbs(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: site + path,
    })),
  };
}
async function listing({ topic, page = "1" }) {
  if (
    !/^[1-9]\d{0,5}$/.test(page) ||
    typeof page !== "string" ||
    (topic !== undefined && !topics.includes(topic))
  )
    return missing;
  const filter = topic ? { "live.topics": topic } : { live: { $ne: null } };
  const rows = await Article.find(filter)
    .select(
      "live.title live.slug live.summary live.topics live.alt live.cover published",
    )
    .sort({ published: -1, _id: -1 })
    .skip((page - 1) * 9)
    .limit(10)
    .lean();
  if (!rows.length && (page !== "1" || topic)) return missing;
  const available = await Article.distinct("live.topics", {
    live: { $ne: null },
  });
  const path = (n, t) =>
    "/blog" +
    (n > 1 ? "?page=" + n : "") +
    (t ? (n > 1 ? "&" : "?") + "topic=" + encodeURIComponent(t) : "");
  const title =
    "Про чай" +
    (topic ? " · " + topic : "") +
    (page === "1" ? "" : " · Страница " + page);
  const canonicalPath = path(+page, topic);
  const html = `<a href="/">Главная</a><h1>${e(title)}</h1>
 <nav aria-label="Темы"><a href="/blog">Все статьи</a> ${topics
   .filter((t) => available.includes(t))
   .map((t) => `<a href="${path(1, t)}">${t}</a>`)
   .join(" ")}</nav>
 <div class="tea-grid">${
   rows
     .slice(0, 9)
     .map(
       ({ live: a, published }, i) =>
         `<article>${img(a.cover, a.alt, i > 0)}<small>${date(published)} · ${a.topics.join(", ")}</small><h2>${link(a)}</h2><p>${e(a.summary)}</p></article>`,
     )
     .join("") ||
   '<section class="tea-answer"><h2>Как выбрать чай по вкусу?</h2><p>Здесь появятся сравнения сортов, заметки о вкусе и рецепты заваривания. А пока можно выбрать чай в каталоге и начать с пробника.</p><a href="/catalog">Перейти в каталог →</a></section>'
 }</div>
 <nav>${page > 1 ? `<a href="${e(path(page - 1, topic))}">← Назад</a>` : ""} ${rows.length > 9 ? `<a href="${e(path(+page + 1, topic))}">Далее →</a>` : ""}</nav>`;
  return {
    html,
    seo: {
      title: title + " | Чудо чай",
      canonicalPath,
      description: title + ". Выбор сортов, вкус и способы заваривания.",
      noIndex: !!topic,
      image: rows[0]?.live.cover || "/logo.png",
      jsonLd: crumbs([
        ["Главная", "/"],
        [title, canonicalPath],
      ]),
    },
  };
}
function renderBlock(b, i, products, size) {
  const text = e(b.text),
    lines = text.split("\n");
  switch (b.type) {
    case "product": {
      const p = products.find((p) => String(p._id) === b.id);
      if (!p)
        return '<p>Чай больше не представлен. <a href="/catalog">Выбрать другой</a></p>';
      const grams = p.unit !== "pieces";
      return `<aside><a data-place="recommendation-${i}" href="${getProductPath(p)}">${img(p.images?.find((m) => m.type !== "video")?.url, p.name)}${e(p.name)}</a>
 <p>${text}</p>${p.price} ₽ / ${grams ? "100 г" : "шт."} · ${p.remains > 0 ? "В наличии" : "Нет в наличии"} ${grams && p.remains >= size ? " · Есть пробник " + size + " г" : ""}</aside>`;
    }
    case "image":
      return `<figure>${img(b.url, b.alt)}<figcaption>${text}</figcaption></figure>`;
    case "link":
      return `<p><a data-place="text-${i}" href="${e(b.url)}">${text}</a></p>`;
    case "table":
      return `<div tabindex="0" class="tea-table"><table>${lines
        .map(
          (l, n) =>
            "<tr>" +
            l
              .split("|")
              .map((c) => (n ? `<td>${c}</td>` : `<th>${c}</th>`))
              .join("") +
            "</tr>",
        )
        .join("")}</table></div>`;
    case "ul":
    case "ol":
      return `<${b.type}>${lines.map((l) => `<li>${l}</li>`).join("")}</${b.type}>`;
    default:
      return `<${b.type} id="part-${i}">${text}</${b.type}>`;
  }
}
async function article({
  _id,
  live: a,
  published = new Date(),
  modified = new Date(),
}) {
  const [products, related, size] = await Promise.all([
    Product.find({ _id: { $in: a.products } }).lean(),
    Article.find({ _id: { $in: a.related }, live: { $ne: null } }).lean(),
    getSamplerSizeGrams(),
  ]);
  const toc = a.blocks
    .map((b, i) =>
      /^h[23]$/.test(b.type)
        ? `<li><a href="#part-${i}">${e(b.text)}</a></li>`
        : "",
    )
    .filter(Boolean);
  const html = `<article class="tea-story"><nav><a href="/">Главная</a> / <a href="/blog">Про чай</a> / ${e(a.title)}</nav>
 <h1>${e(a.title)}</h1><small>${e(a.author)} · ${date(published)}${modified > published ? " · Обновлено " + date(modified) : ""}</small>
 <p class="tea-answer">${e(a.answer)}</p>${img(a.cover, a.alt, false)}
 ${toc.length > 1 ? `<nav>Содержание<ol>${toc.join("")}</ol></nav>` : ""}
 ${a.blocks.map((b, i) => renderBlock(b, i, products, size)).join("")}
 <p><a href="/catalog" data-place="end">Выбрать чай в каталоге →</a></p>
 ${related.length ? "<h2>Читайте также</h2>" + related.map((r) => "<p>" + link(r.live) + "</p>").join("") : ""}</article>`;
  const canonicalPath = "/blog/" + a.slug;
  return {
    html,
    id: String(_id),
    slug: a.slug,
    seo: {
      canonicalPath,
      title: a.seoTitle || a.title + " | Чудо чай",
      description: a.description || a.summary,
      image: a.cover,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: a.title,
          author: { "@type": "Person", name: a.author },
          datePublished: published,
          dateModified: modified,
          image: site + a.cover,
          mainEntityOfPage: site + canonicalPath,
        },
        crumbs([
          ["Главная", "/"],
          ["Про чай", "/blog"],
          [a.title, canonicalPath],
        ]),
      ],
    },
  };
}
async function page(slug, query) {
  if (!slug) return listing(query);
  const row = await Article.findOne({
    addresses: slug,
    live: { $ne: null },
  }).lean();
  if (!row || !row.history.includes(slug)) return missing;
  if (row.live.slug !== slug) return { redirect: "/blog/" + row.live.slug };
  return article(row);
}
async function documentHtml(data) {
  const response = await fetch(
    process.env.BLOG_TEMPLATE || "http://localhost:3003/index.html",
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) throw Error("Blog template unavailable");
  const { title, description, canonicalPath, image, jsonLd, noIndex } =
    data.seo;
  const url = site + canonicalPath;
  const meta = `<title>${e(title)}</title>
 <meta data-seo-managed name="description" content="${e(description)}">
 <link data-seo-managed rel="canonical" href="${e(url)}">
 ${noIndex ? '<meta data-seo-managed name="robots" content="noindex">' : ""}
 ${Object.entries({
   title,
   description,
   url,
   type: data.id ? "article" : "website",
   image: image ? site + image : site + "/logo.png",
 })
   .map(
     ([k, v]) => `<meta data-seo-managed property="og:${k}" content="${e(v)}">`,
   )
   .join("")}
 ${jsonLd ? `<script data-seo-managed type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</script>` : ""}`;
  return (await response.text())
    .replace(/<(?:meta|link)\b[^>]*data-seo-managed[^>]*>/gi, "")
    .replace(/<title>.*?<\/title>/s, () => meta)
    .replace(
      '<div id="root"></div>',
      () =>
        `<div id="root"><main class="tea-blog" data-blog="${e(JSON.stringify({ ...data, html: undefined }))}">${data.html}</main></div>`,
    );
}
module.exports = { page, article, documentHtml, missing };
