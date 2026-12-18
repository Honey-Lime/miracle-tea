import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import PhotoUploadField from "../../components/PhotoUploadField";

const url = "/admin/blog";
const types = {
  p: "Абзац",
  h2: "Заголовок H2",
  h3: "Заголовок H3",
  strong: "Жирный",
  em: "Курсив",
  ul: "Список",
  ol: "Нумерация",
  blockquote: "Цитата",
  table: "Таблица",
  image: "Фото",
  link: "Ссылка",
  product: "Товар",
};
const empty = { draft: { blocks: [], topics: [], related: [] } };
const failure = (e) => alert(e.response?.data?.message || "Ошибка запроса");
function Photo({ value, onChange, lock }) {
  return (
    <PhotoUploadField
      photos={value ? [{ url: value }] : []}
      note="JPEG, PNG или WebP до 4 МБ"
      onRemovePhoto={() => onChange("")}
      onAddFiles={(files) => {
        lock(true);
        const body = new FormData();
        body.append("photo", files[0]);
        api
          .post(url + "/upload", body)
          .then((r) => onChange(r.data.url))
          .catch(failure)
          .finally(() => lock(false));
      }}
    />
  );
}
function Moderation() {
  const [rows, set] = useState([]);
  function load() {
    api
      .get(url + "/comments")
      .then((r) => set(r.data))
      .catch(failure);
  }
  useEffect(load, []);
  return (
    <section>
      <h2>Комментарии</h2>
      {!rows.length && "Пока нет комментариев"}
      {["pending", "approved", "hidden"].map((status, i) => (
        <div key={status}>
          <h3>{["На проверке", "Опубликованы", "Скрыты"][i]}</h3>
          {rows
            .filter((c) => c.status === status)
            .map((c) => {
              const path = url + "/comments/" + c._id;
              function update(status, reply = c.reply) {
                api.patch(path, { status, reply }).then(load).catch(failure);
              }
              return (
                <article key={c._id}>
                  <b>{c.title}</b> ·{" "}
                  {new Date(c.createdAt).toLocaleString("ru-RU")}
                  <p>{c.text}</p>
                  <p>{c.reply}</p>
                  <button onClick={() => update("approved")}>Одобрить</button>
                  <button onClick={() => update("hidden")}>Скрыть</button>
                  <button
                    onClick={() => {
                      const s = prompt("Ответ редакции", c.reply || "");
                      if (s !== null) update(status, s);
                    }}
                  >
                    Ответить
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Удалить комментарий?"))
                        api.delete(path).then(load).catch(failure);
                    }}
                  >
                    Удалить
                  </button>
                </article>
              );
            })}
        </div>
      ))}
    </section>
  );
}
export default function BlogAdmin() {
  const { isAdmin } = useAuth();
  const [{ rows, topics }, setList] = useState({ rows: [], topics: [] }),
    [products, setProducts] = useState([]);
  const [row, setRow] = useState(null),
    [dirty, mark] = useState(false),
    [preview, show] = useState(""),
    [status, filter] = useState(""),
    [query, search] = useState(""),
    [busy, lock] = useState(false),
    [message, notify] = useState("");
  function load() {
    api
      .get(url)
      .then((r) => setList(r.data))
      .catch(failure);
  }
  useEffect(() => {
    if (isAdmin) {
      load();
      api
        .get("/products")
        .then((r) => setProducts(r.data))
        .catch(failure);
    }
  }, [isAdmin]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    function click(e) {
      if (e.target.closest("a") && !confirm("Уйти без сохранения?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    const index = history.state?.idx;
    function leave(event) {
      const delta = index - event.state?.idx;
      if (delta && !confirm("Уйти без сохранения?")) {
        event.stopImmediatePropagation();
        history.go(delta);
      }
    }
    window.addEventListener("popstate", leave, true);
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("popstate", leave, true);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  if (!isAdmin) return <p>Только для администратора</p>;
  const d = row?.draft;
  function change(patch) {
    mark(true);
    show("");
    notify("");
    setRow((r) => ({ ...r, draft: { ...r.draft, ...patch } }));
  }
  function open(next) {
    setRow(next);
    mark(false);
    show("");
    notify("");
  }
  async function save(action) {
    if (
      action === "hide" &&
      !confirm("Снять публикацию и закрыть несохранённые правки?")
    )
      return;
    lock(true);
    try {
      if (action === "preview") {
        show((await api.post(url + "/preview", d)).data.html);
        return;
      }
      open(
        (
          await api.post(url, {
            key: row._id,
            version: row.__v,
            data: d,
            action,
          })
        ).data,
      );
      notify(
        {
          save: "Черновик сохранён",
          publish: "Опубликовано",
          hide: "Снято с публикации",
        }[action],
      );
      load();
    } catch (e) {
      failure(e);
    } finally {
      lock(false);
    }
  }
  function choice(key, value, name) {
    return (
      <label key={value}>
        <input
          type="checkbox"
          checked={d[key].includes(value)}
          onChange={(e) =>
            change({
              [key]: e.target.checked
                ? [...d[key], value]
                : d[key].filter((v) => v !== value),
            })
          }
        />{" "}
        {name}
      </label>
    );
  }
  return (
    <div className="tea-blog tea-admin ym-hide-content">
      <h1>Про чай</h1>
      {!d ? (
        <>
          <button onClick={() => open(empty)}>Новая статья</button>
          <input
            placeholder="Поиск по заголовку или адресу"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select value={status} onChange={(e) => filter(e.target.value)}>
            <option value="">Все статусы</option>
            <option>Черновик</option>
            <option>Опубликовано</option>
          </select>
          {rows.map((a) => {
            const state = a.live ? "Опубликовано" : "Черновик";
            return (
              (!status || state === status) &&
              (a.draft.title + " " + a.draft.slug)
                .toLowerCase()
                .includes(query.toLowerCase()) && (
                <p key={a._id}>
                  <button
                    onClick={() =>
                      api
                        .get(url + "/" + a._id)
                        .then((r) => open(r.data))
                        .catch(failure)
                    }
                  >
                    {a.draft.title}
                  </button>{" "}
                  {state} · /blog/{a.live?.slug || a.draft.slug}
                </p>
              )
            );
          })}
          <Moderation />
        </>
      ) : (
        <fieldset disabled={busy}>
          <button
            onClick={() => {
              if (!dirty || confirm("Закрыть без сохранения?")) open(null);
            }}
          >
            ← Все статьи
          </button>
          {Object.entries({
            title: "Заголовок",
            slug: "Адрес после /blog/ (автоматически, если пусто)",
            author: "Автор",
            summary: "Анонс",
            answer: "Краткий ответ",
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <textarea
                rows={k === "answer" ? 4 : 2}
                value={d[k] || ""}
                onChange={(e) => change({ [k]: e.target.value })}
              />
            </label>
          ))}
          <h3>Темы</h3>
          {topics.map((t) => choice("topics", t, t))}
          <h3>Обложка</h3>
          <Photo
            lock={lock}
            value={d.cover}
            onChange={(cover) => change({ cover })}
          />
          <input
            placeholder="Описание обложки (alt)"
            value={d.alt || ""}
            onChange={(e) => change({ alt: e.target.value })}
          />
          <h2>Содержание</h2>
          {d.blocks.map((b, i) => {
            function replace(patch) {
              change({
                blocks: d.blocks.map((v, j) =>
                  j === i ? { ...v, ...patch } : v,
                ),
              });
            }
            function move(step) {
              const blocks = [...d.blocks];
              blocks.splice(i, 1);
              blocks.splice(i + step, 0, b);
              change({ blocks });
            }
            return (
              <article key={i}>
                <b>{types[b.type]}</b>{" "}
                <button disabled={!i} onClick={() => move(-1)}>
                  ↑
                </button>
                <button
                  disabled={i === d.blocks.length - 1}
                  onClick={() => move(1)}
                >
                  ↓
                </button>
                <button
                  onClick={() =>
                    change({ blocks: d.blocks.filter((_, j) => i !== j) })
                  }
                >
                  Убрать
                </button>
                {b.type === "image" && (
                  <>
                    <Photo
                      lock={lock}
                      value={b.url}
                      onChange={(url) => replace({ url })}
                    />
                    <input
                      placeholder="Описание (alt)"
                      value={b.alt || ""}
                      onChange={(e) => replace({ alt: e.target.value })}
                    />
                  </>
                )}
                {b.type === "product" && (
                  <select
                    value={b.id || ""}
                    onChange={(e) => replace({ id: e.target.value })}
                  >
                    <option value="">Выберите товар</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                {b.type === "link" && (
                  <input
                    placeholder="https:// или /catalog"
                    value={b.url || ""}
                    onChange={(e) => replace({ url: e.target.value })}
                  />
                )}
                <textarea
                  style={{
                    fontWeight: ["strong", "h2", "h3"].includes(b.type)
                      ? 700
                      : 400,
                    fontStyle: b.type === "em" ? "italic" : "normal",
                  }}
                  placeholder={
                    {
                      table: "Первая строка — заголовки. Разделитель ячеек |",
                      ul: "Пункт на строку",
                      ol: "Пункт на строку",
                      image: "Подпись",
                      product: "Почему подходит этот чай",
                    }[b.type] || "Текст"
                  }
                  value={b.text}
                  onChange={(e) => replace({ text: e.target.value })}
                />
              </article>
            );
          })}
          {Object.entries(types).map(([type, label]) => (
            <button
              key={type}
              onClick={() =>
                change({ blocks: [...d.blocks, { type, text: "" }] })
              }
            >
              + {label}
            </button>
          ))}
          <h3>Читайте также</h3>
          {rows
            .filter((a) => a._id !== row._id)
            .map((a) => choice("related", a._id, a.draft.title))}
          <h3>Поисковый сниппет</h3>
          <input
            placeholder="SEO title"
            value={d.seoTitle || ""}
            onChange={(e) => change({ seoTitle: e.target.value })}
          />
          <textarea
            placeholder="SEO description"
            value={d.description || ""}
            onChange={(e) => change({ description: e.target.value })}
          />
          <article>
            <b>{d.seoTitle || d.title + " | Чудо чай"}</b>
            <p>www.чудочай.рф/blog/{d.slug || "…"}</p>
            {d.description || d.summary}
          </article>
          <button onClick={() => save("save")}>Сохранить черновик</button>
          <button onClick={() => save("preview")}>Предпросмотр</button>
          <button onClick={() => save("publish")}>Опубликовать</button>
          {row.live && (
            <button onClick={() => save("hide")}>Снять с публикации</button>
          )}
          <p role="status">{message}</p>
          {preview && <div dangerouslySetInnerHTML={{ __html: preview }} />}
        </fieldset>
      )}
    </div>
  );
}
