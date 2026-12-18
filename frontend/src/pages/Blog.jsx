import { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSeo } from "../components/Seo";
import { useAuth } from "../context/AuthContext";
import { shopClick } from "../services/metrics";
import api from "../services/api";
import "./Blog.css";

let root = document.querySelector("#root > [data-blog]");
let initial = root && {
  ...JSON.parse(root.dataset.blog),
  html: root.innerHTML,
};

function Discussion({ id }) {
  const { user, openLoginModal } = useAuth();
  const [page, setPage] = useState(1),
    [list, setList] = useState({ rows: [] }),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const url = "/blog/comments/" + id;
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    api
      .get(url + "?page=" + page)
      .then((r) => {
        if (active) setList(r.data);
      })
      .catch(() => setMessage("Не удалось загрузить обсуждение"));
    return () => {
      active = false;
    };
  }, [url, page]);
  useEffect(() => {
    if (user && pending.current) {
      document.getElementById("tea-comment")?.focus();
      pending.current = false;
    }
  }, [user]);
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy) return;
    setBusy(true);
    try {
      await api.post(url, { text: form.elements.comment.value });
      form.reset();
      setMessage("Спасибо! Комментарий появится после одобрения.");
    } catch (error) {
      setMessage(
        {
          429: "Подождите 30 секунд",
          409: "Этот комментарий уже отправлен",
          401: "Войдите снова",
        }[error.response?.status] || "Не удалось отправить комментарий",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="tea-story ym-hide-content" id="discussion">
      <h2>Обсуждение</h2>
      {list.rows.map((c) => (
        <article key={c._id}>
          <small>
            Читатель · {new Date(c.createdAt).toLocaleDateString("ru-RU")}
          </small>
          <p>{c.text}</p>
          {c.reply && <blockquote>Чудо чай · {c.reply}</blockquote>}
        </article>
      ))}
      {page > 1 && <button onClick={() => setPage(page - 1)}>Назад</button>}
      {list.more && <button onClick={() => setPage(page + 1)}>Далее</button>}
      {user ? (
        <form onSubmit={send}>
          <label>
            Ваш комментарий
            <textarea
              id="tea-comment"
              className="ym-disable-keys"
              name="comment"
              required
              maxLength={1500}
            />
          </label>
          <button disabled={busy}>Отправить</button>
        </form>
      ) : (
        <button
          onClick={() => {
            pending.current = true;
            openLoginModal();
          }}
        >
          Войти, чтобы комментировать
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
export default function Blog() {
  const { pathname, search } = useLocation(),
    navigate = useNavigate();
  const [data, set] = useState(initial);
  useSeo(data?.seo || { enabled: false });
  useEffect(() => {
    initial = null;
    root = null;
    if (data) return;
    const controller = new AbortController();
    fetch("/api" + pathname + search, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        if (controller.signal.aborted) return;
        if (d.redirect) navigate(d.redirect + search, { replace: true });
        else if (d.html) set(d);
        else throw Error();
      })
      .catch(() => {
        if (!controller.signal.aborted)
          set({
            html: "Не удалось загрузить страницу",
            seo: { title: "Про чай", noIndex: true },
          });
      });
    return () => controller.abort();
  }, [pathname, search, navigate, data]);
  useEffect(() => {
    if (!data) return;
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
    if (!data.id) return;
    const track = (event) => shopClick(event, data);
    document.addEventListener("click", track, true);
    return () => document.removeEventListener("click", track, true);
  }, [data]);
  function follow(event) {
    const a = event.target.closest("a");
    if (
      !a ||
      a.origin !== location.origin ||
      a.hash ||
      event.button ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    navigate(a.pathname + a.search);
  }
  return (
    <div className="tea-blog">
      {data ? (
        <>
          <div
            onClick={follow}
            dangerouslySetInnerHTML={{ __html: data.html }}
          />
          {data.id && <Discussion id={data.id} />}
        </>
      ) : (
        "Загрузка…"
      )}
    </div>
  );
}
