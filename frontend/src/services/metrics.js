let previous;
const orders = new Set();
function send(...args) {
  try {
    window.ym?.(111028778, ...args);
  } catch {
    /* Analytics is optional. */
  }
}
export function goal(name, params) {
  send("reachGoal", name, params);
}
export function measureStorefront() {
  const section = location.pathname.split("/")[1];
  if (!["catalog", "tea"].includes(section)) return;
  const device = window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
  import("web-vitals").then(({ onLCP, onINP, onCLS }) => {
    function report({ name, value, rating }) {
      const rounded = name === "CLS" ? Number(value.toFixed(3)) : Math.round(value);
      send("params", { web_vitals: { [section]: { [device]: { [name]: { [rating]: rounded } } } } });
    }
    onLCP(report);
    onINP(report);
    onCLS(report);
  }).catch(() => { /* Keep shopping available if analytics fails to load. */ });
}
export function hit(title) {
  try {
    const url = new URL(location.href);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (!/^(page|topic|tag|utm_\w+|yclid|gclid)$/i.test(key))
        url.searchParams.delete(key);
    }
    if (previous === url.href) return;
    send("hit", url.href, { title, referer: previous ?? document.referrer });
    previous = url.href;
  } catch {
    /* Fail open */
  }
}
export function orderCreated(order, test) {
  const key = order._id || order.id;
  if (!key || test || order.isTest || order.testOrder || orders.has(key))
    return;
  orders.add(key);
  try {
    if (sessionStorage.getItem("goal:" + key)) return;
    sessionStorage.setItem("goal:" + key, "1");
  } catch {
    /* In-memory guard remains active. */
  }
  goal("order_created");
}
export function shopClick(event, article) {
  const a = event.target.closest("a");
  if (!a || a.origin !== location.origin) return;
  const product = a.pathname.match(
    /^\/(?:tea|product)\/.*?([a-f0-9]{24})$/i,
  )?.[1];
  if (!product && a.pathname !== "/catalog") return;
  const place =
    a.dataset.place ||
    (a.closest("header") ? "header" : a.closest("footer") ? "footer" : "menu");
  const destination = product ? "product" : "catalog";
  goal("blog_shop_click", {
    blog: {
      [article.id]: {
        [article.slug]: { [place]: { [destination]: product || "catalog" } },
      },
    },
  });
}
