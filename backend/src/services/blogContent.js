const { slugifyProductName } = require("../utils/seo");
const topics = [
  "Пуэр",
  "Улун",
  "Чёрный чай",
  "Да Хун Пао",
  "Те Гуань Инь",
  "Зелёный чай",
  "Заваривание",
];
function check(ok, message = "Проверьте поля статьи") {
  if (!ok) throw Object.assign(new Error(message), { status: 400 });
}
function clean(s = "", max = 500) {
  check(typeof s === "string" && s.length <= max);
  return s.trim();
}
function id(value) {
  check(
    typeof value === "string" && /^[a-f0-9]{24}$/.test(value),
    "Неверный ID",
  );
  return value;
}
function photo(url) {
  check(
    /^\/uploads\/blog-[a-f0-9-]{36}\.webp$/.test(clean(url)),
    "Загрузите изображение",
  );
  return url;
}
function block(b) {
  check(
    b &&
      [
        "p",
        "strong",
        "em",
        "h2",
        "h3",
        "ul",
        "ol",
        "table",
        "blockquote",
        "link",
        "image",
        "product",
      ].includes(b.type),
  );
  const out = { type: b.type, text: clean(b.text, 8000) };
  if (b.type === "link") {
    out.url = clean(b.url);
    check(
      /^(https:\/\/[^/?#]+|\/(?!\/))/.test(out.url) &&
        !/[\\\s\u0000-\u001f]/.test(out.url),
      "Укажите HTTPS или путь от корня",
    );
  }
  if (b.type === "image") {
    out.url = photo(b.url);
    out.alt = clean(b.alt);
    check(out.alt, "Введите alt");
  }
  if (b.type === "product") out.id = id(b.id);
  return out;
}
function normalize(input, publish) {
  check(
    input &&
      Array.isArray(input.blocks) &&
      input.blocks.length <= 150 &&
      Array.isArray(input.topics) &&
      Array.isArray(input.related),
  );
  const title = clean(input.title, 180);
  const slug =
    clean(input.slug, 120) ||
    slugifyProductName(title).slice(0, 120).replace(/-$/, "");
  check(
    title &&
      /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) &&
      ![
        "admin",
        "api",
        "preview",
        "edit",
        "new",
        "page",
        "comments",
        "search",
        "topic",
        "feed",
        "rss",
        "upload",
        "draft",
        "product",
        "sitemap",
        "login",
        "tags",
        "categories",
      ].includes(slug),
    "Проверьте заголовок и адрес",
  );
  const selected = [...new Set(input.topics)];
  check(selected.every((t) => topics.includes(t)));
  if (
    selected.some((t) => topics.slice(3, 5).includes(t)) &&
    !selected.includes("Улун")
  )
    selected.push("Улун");
  const blocks = input.blocks.map(block);
  const data = {
    title,
    slug,
    blocks,
    topics: selected,
    author: clean(input.author, 100),
    summary: clean(input.summary),
    answer: clean(input.answer, 1500),
    cover: input.cover ? photo(input.cover) : "",
    alt: clean(input.alt),
    seoTitle: clean(input.seoTitle, 180),
    description: clean(input.description),
    related: input.related.map(id),
    products: blocks.filter((b) => b.type === "product").map((b) => b.id),
  };
  if (publish)
    check(
      data.author &&
        data.summary &&
        data.answer &&
        data.cover &&
        data.alt &&
        selected.length &&
        blocks.length &&
        blocks.every((b) => b.text),
      "Для публикации заполните автора, тему, обложку с alt, анонс, ответ и все блоки",
    );
  return data;
}
module.exports = { normalize, topics, check, id, clean };
