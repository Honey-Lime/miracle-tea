const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");
const { normalize } = require("../src/services/blogContent");
const { Article, Comment } = require("../src/models/Blog");
const User = require("../src/models/User");
const data = {
  title: "Про пуэр",
  author: "Автор",
  summary: "Анонс",
  answer: "Кратко",
  topics: ["Да Хун Пао"],
  cover: "/uploads/blog-" + randomUUID() + ".webp",
  alt: "Лист",
  blocks: [{ type: "p", text: "<script>alert(1)</script>" }],
  related: [],
};
test("editor validates markup, topics and slugs", () => {
  assert.equal(normalize(data, true).slug, "pro-puer");
  assert.ok(normalize(data, true).topics.includes("Улун"));
  for (const patch of [
    { slug: "admin" },
    { blocks: [{ type: "script" }] },
    { blocks: [{ type: "link", url: "javascript:alert(1)" }] },
    { cover: "data:text/html,test" },
  ])
    assert.throws(() => normalize({ ...data, ...patch }, true));
});
test("SPA attribution, goals, order deduplication and blocked counter", async () => {
  const events = [];
  global.window = { ym: (...args) => events.push(args) };
  global.document = { referrer: "https://ya.ru/" };
  global.location = new URL("https://example.org/blog/a?token=private");
  const { goal, hit, orderCreated, shopClick } =
    await import("../../frontend/src/services/metrics.js");
  hit("A");
  location.hash = "section";
  hit("A");
  location.href = "https://example.org/blog/b";
  hit("B");
  shopClick(
    {
      target: {
        closest: () => ({
          origin: location.origin,
          pathname: "/catalog",
          dataset: { place: "end" },
        }),
      },
    },
    { id: "2", slug: "b" },
  );
  location.pathname = "/catalog";
  hit("Shop");
  for (const name of ["shop_view", "cart_add_success", "checkout_start"])
    goal(name);
  orderCreated({ id: "test", isTest: true });
  orderCreated({ id: "1" });
  orderCreated({ id: "1" });
  assert.equal(events[0][3].referer, document.referrer);
  assert.equal(events[1][3].referer, "https://example.org/blog/a");
  assert.equal(events[2][3].blog["2"].b.end.catalog, "catalog");
  assert.deepEqual(
    events.filter((e) => e[1] === "reachGoal").map((e) => e[2]),
    [
      "blog_shop_click",
      "shop_view",
      "cart_add_success",
      "checkout_start",
      "order_created",
    ],
  );
  assert(!JSON.stringify(events).includes("private"));
  window.ym = () => {
    throw Error();
  };
  goal("shop_view");
});
// Use a disposable loopback database only, never the application's connection.
test(
  "HTTP publication lifecycle, permissions, moderation, sitemap and SSR",
  { skip: !process.env.BLOG_TEST_PORT },
  async (t) => {
    const port = Number(process.env.BLOG_TEST_PORT);
    await mongoose.connect(
      "mongodb://127.0.0.1:" + port + "/test_" + randomUUID(),
    );
    t.after(async () => {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await Promise.all([Article.init(), Comment.init()]);
    process.env.JWT_SECRET = randomUUID();
    async function token(isAdmin) {
      const userId = new mongoose.Types.ObjectId();
      await User.collection.insertOne({
        _id: userId,
        isAdmin,
        email: randomUUID(),
      });
      return jwt.sign({ userId }, process.env.JWT_SECRET);
    }
    const admin = await token(true),
      reader = await token(false);
    const app = express();
    app.use(express.json(), require("../src/routes/blog"));
    app.use("/api", require("../src/routes/seoRoutes"));
    app.get("/index.html", (req, res) =>
      res.sendFile(require.resolve("../../frontend/index.html")),
    );
    const server = app.listen(0, "127.0.0.1");
    await require("node:events").once(server, "listening");
    t.after(() => server.close());
    const base = "http://127.0.0.1:" + server.address().port;
    process.env.BLOG_TEMPLATE = base + "/index.html";
    async function call(
      path,
      status = 200,
      who,
      body,
      method = body ? "POST" : "GET",
    ) {
      const r = await fetch(base + path, {
        method,
        redirect: "manual",
        headers: {
          "Content-Type": "application/json",
          ...(who ? { Authorization: "Bearer " + who } : {}),
        },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, status, path + " " + r.status);
      return r;
    }
    const api = "/api/admin/blog";
    await call(api, 401);
    await call(api + "/preview", 403, reader, data);
    const preview = await call(api + "/preview", 200, admin, data);
    assert.equal(preview.headers.get("x-robots-tag"), "noindex");
    let row;
    async function save(action, patch = {}) {
      row = await (
        await call(api, 200, admin, {
          action,
          data: { ...data, ...patch },
          key: row?._id,
          version: row?.__v,
        })
      ).json();
    }
    await save("save");
    await call("/blog/pro-puer", 404);
    await save("publish");
    await save("save", { title: "Секрет" });
    const feed = await (await call("/api/blog")).json();
    assert(feed.html.includes('href="/blog/pro-puer"'));
    assert(feed.html.includes('href="/blog" aria-current="true"'));
    assert(!feed.html.includes("Секрет"));
    const topic = encodeURIComponent("Улун");
    const filtered = await (await call("/api/blog?topic=" + topic)).json();
    assert(filtered.html.includes(`href="/blog?topic=${topic}" aria-current="true"`));
    const html = await (await call("/blog/pro-puer")).text();
    assert(!html.includes("Секрет"));
    assert(html.includes("&lt;script&gt;"));
    assert.equal(html.match(/rel="canonical"/g).length, 1);
    assert(html.includes("BlogPosting"));
    const comments = "/api/blog/comments/" + row._id;
    await call(comments, 401, null, { text: "x" });
    await call(comments, 201, reader, { text: "<b>вопрос</b>" });
    await call(comments, 429, reader, { text: "ещё" });
    const list = async () => (await (await call(comments)).json()).rows;
    assert.equal((await list()).length, 0);
    const c = await Comment.findOne();
    const path = api + "/comments/" + c.id;
    await call(path, 403, reader, { status: "approved" }, "PATCH");
    await call(
      path,
      204,
      admin,
      { status: "approved", reply: "Ответ" },
      "PATCH",
    );
    assert.equal((await list())[0].reply, "Ответ");
    assert.equal((await list())[0].user, undefined);
    await call(path, 204, admin, { status: "hidden" }, "PATCH");
    assert.equal((await list()).length, 0);
    await save("publish", { slug: "b" });
    await save("publish", { slug: "c" });
    await call(api, 409, admin, { action: "save", data });
    assert.equal(
      (await call("/blog/pro-puer", 301)).headers.get("location"),
      "/blog/c",
    );
    const sitemap = async () => (await call("/api/sitemap.xml")).text();
    assert((await sitemap()).includes("/blog/c"));
    await save("hide");
    assert(!(await sitemap()).includes("/blog/c"));
    for (const slug of ["pro-puer", "b", "c", "unknown"])
      await call("/blog/" + slug, 404);
    await call(comments, 404, reader, { text: "x" });
  },
);
