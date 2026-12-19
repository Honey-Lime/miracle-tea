const { Article } = require("../models/Blog");
const Product = require("../models/Product");
const { getProductPath } = require("../utils/seo");
const { getSamplerSizeGrams } = require("./samplerService");
const { topics } = require("./blogContent");
const { site, e, crumbs, renderDocument } = require("./seoDocument");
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

function feedEntry({ live: a, published }, index) {
  const label = published.toLocaleDateString("ru-RU", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow",
  });
  return `<article class="tea-entry">
    <div class="tea-byline"><time datetime="${published.toISOString()}">${label}</time>
      <span>${a.topics.map(e).join(" · ")}</span></div>
    <h2><a href="/blog/${a.slug}">${e(a.title)}</a></h2>
    ${img(a.cover, a.alt, index > 0)}
    <p>${e(a.summary)}</p>
    <span class="tea-read" aria-hidden="true">Читать статью <span>→</span></span>
  </article>`;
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
  const filters = [undefined, ...topics.filter((t) => available.includes(t))];
  const html = `<div class="tea-feed">
    <a class="tea-home" href="/">← Главная</a>
    <div class="tea-mast">
      <h1>Про чай</h1>
      <p>Как выбрать чай по вкусу и заварить его дома</p>
    </div>
    ${rows.length ? `<nav class="tea-topics" aria-label="Темы">${filters.map((t) =>
      `<a href="${path(1, t)}"${topic === t ? ' aria-current="true"' : ""}>${t || "Все статьи"}</a>`
    ).join("")}</nav>
    ${rows.slice(0, 9).map(feedEntry).join("")}` :
    '<section class="tea-answer"><h2>Пока готовим первые статьи</h2><p>Загляните в каталог, чтобы подобрать чай по составу и аромату.</p><a href="/catalog">Перейти в каталог →</a></section>'}
    ${page > 1 || rows.length > 9 ? `<nav class="tea-pager" aria-label="Страницы">
      ${page > 1 ? `<a href="${e(path(page - 1, topic))}">← Назад</a>` : ""}
      <span>Страница ${page}</span>
      ${rows.length > 9 ? `<a href="${e(path(+page + 1, topic))}">Далее →</a>` : ""}
    </nav>` : ""}
  </div>`;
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
function documentHtml(data) {
  return renderDocument(data, `<main class="tea-blog" data-blog="${e(JSON.stringify({ ...data, html: undefined }))}">${data.html}</main>`);
}
module.exports = { page, article, documentHtml, missing };
