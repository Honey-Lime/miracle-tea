const express = require("express");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const sharp = require("sharp");
const multer = require("multer");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const User = require("../models/User");
const { Article, Comment, Throttle } = require("../models/Blog");
const {
  topics,
  normalize,
  id,
  check,
  clean,
} = require("../services/blogContent");
const {
  page,
  article,
  documentHtml,
  missing,
} = require("../services/blogRender");
const router = express.Router(),
  manage = express.Router();
router.use(["/blog", "/api/blog", "/api/admin/blog"], (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
router.use(
  "/api/admin/blog",
  auth,
  admin,
  (req, res, next) => {
    res.set("X-Robots-Tag", "noindex");
    next();
  },
  manage,
);
manage.get("/", async (req, res) => {
  res.json({
    topics,
    rows: await Article.find()
      .select("draft.title draft.slug live.slug updatedAt")
      .sort({ updatedAt: -1 })
      .lean(),
  });
});
manage.get("/comments", async (req, res) => {
  const rows = await Comment.find()
    .sort({ createdAt: -1 })
    .select("-user")
    .lean();
  const articles = await Article.find().select("draft.title live.title").lean();
  const titles = new Map(
    articles.map((a) => [String(a._id), a.live?.title || a.draft.title]),
  );
  res.json(rows.map((c) => ({ ...c, title: titles.get(String(c.article)) })));
});
manage.patch("/comments/:id", async (req, res) => {
  const { status, reply } = req.body;
  check(["pending", "approved", "hidden"].includes(status));
  const result = await Comment.findByIdAndUpdate(id(req.params.id), {
    status,
    reply: clean(reply, 1500),
  });
  res.sendStatus(result ? 204 : 404);
});
manage.delete("/comments/:id", async (req, res) => {
  await Comment.findByIdAndDelete(id(req.params.id));
  res.sendStatus(204);
});
manage.post(
  "/upload",
  multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0 } }).single(
    "photo",
  ),
  async (req, res) => {
    const f = req.file;
    check(f, "Нет файла");
    const image = sharp(f.buffer, {
      limitInputPixels: 24000000,
      failOn: "warning",
    });
    const { format } = await image.metadata().catch(() => ({}));
    check(
      ["jpeg", "png", "webp"].includes(format) &&
        f.mimetype === "image/" + format,
      "Нужен JPEG, PNG или WebP",
    );
    const name = "blog-" + randomUUID() + ".webp";
    await image
      .rotate()
      .resize({ width: 1400, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.resolve(__dirname, "../../uploads", name));
    res.json({ url: "/uploads/" + name });
  },
);
manage.get("/:id", async (req, res) => {
  const row = await Article.findById(id(req.params.id));
  if (!row) return res.sendStatus(404);
  res.json(row);
});
manage.post("/preview", async (req, res) => {
  res.json(await article({ _id: "preview", live: normalize(req.body, false) }));
});
manage.post("/", async (req, res) => {
  const { action, data, key, version } = req.body;
  check(["save", "publish", "hide"].includes(action));
  const row = key ? await Article.findById(id(key)) : new Article();
  if (!row) return res.sendStatus(404);
  if (key && row.__v !== version)
    return res
      .status(409)
      .json({ message: "Статья уже изменена. Откройте её заново." });
  if (action === "hide") {
    check(row.live);
    row.live = null;
  } else {
    row.draft = normalize(data, action === "publish");
    if (action === "publish") {
      row.live = row.draft;
      row.modified = new Date();
      row.published ??= row.modified;
      row.history.addToSet(row.draft.slug);
    }
    row.addresses = [...new Set([...row.history, row.draft.slug])];
  }
  await row.save();
  res.json(row);
});
router.get("/api/blog/product/:id", async (req, res) => {
  const rows = await Article.find({ "live.products": id(req.params.id) })
    .select("live.title live.slug")
    .lean();
  res.json(rows.map((r) => r.live));
});
async function publicArticle(req, res, next) {
  const article = id(req.params.id);
  if (!(await Article.exists({ _id: article, live: { $ne: null } })))
    return res.sendStatus(404);
  next();
}
router.get("/api/blog/comments/:id", publicArticle, async (req, res) => {
  const n = Number(req.query.page || 1);
  check(Number.isSafeInteger(n) && n > 0 && n <= 100000);
  const rows = await Comment.find({
    article: req.params.id,
    status: "approved",
  })
    .select("text reply createdAt")
    .sort({ createdAt: -1 })
    .skip((n - 1) * 10)
    .limit(11);
  res.json({ rows: rows.slice(0, 10), more: rows.length > 10 });
});
router.post("/api/blog/comments/:id", auth, publicArticle, async (req, res) => {
  const text = clean(req.body?.text, 1500);
  check(text, "Введите комментарий");
  if (!(await User.exists({ _id: req.userId }))) return res.sendStatus(401);
  try {
    await Throttle.findOneAndUpdate(
      { _id: String(req.userId), expires: { $lte: new Date() } },
      { expires: new Date(Date.now() + 30000) },
      { upsert: true },
    );
  } catch (err) {
    if (err.code === 11000) return res.sendStatus(429);
    throw err;
  }
  await Comment.create({ article: req.params.id, user: req.userId, text });
  res.sendStatus(201);
});
router.get(["/api/blog", "/api/blog/:slug"], async (req, res) => {
  const data = await page(req.params.slug, req.query);
  res.status(data.status || 200).json(data);
});
router.get(["/blog", "/blog/:slug", "/blog/*rest"], async (req, res) => {
  const data = req.params.rest
    ? missing
    : await page(req.params.slug, req.query);
  if (data.redirect)
    return res.redirect(
      301,
      data.redirect + new URL(req.originalUrl, "http://localhost").search,
    );
  res.status(data.status || 200).send(await documentHtml(data));
});
router.use((err, req, res, next) => {
  if (err.code === 11000 || err.name === "VersionError")
    return res
      .status(409)
      .json({
        message: "Адрес занят, комментарий повторяется или версия устарела",
      });
  if (err instanceof multer.MulterError)
    return res.status(400).json({ message: "Одно фото до 4 МБ" });
  if (err.status === 400) return res.status(400).json({ message: err.message });
  next(err);
});
module.exports = router;
