const site = "https://www.xn--80ahqsxxd.xn--p1ai";
const e = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
async function renderDocument(data, body, initial = "") {
  const response = await fetch(
    process.env.BLOG_TEMPLATE || "http://localhost:3003/index.html",
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) throw Error("HTML template unavailable");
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
   image: image ? (image.startsWith("http") ? image : site + image) : site + "/logo.png",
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
      /<div id="root">(?:<main[^>]*>.*?<\/main>)?<\/div>/s,
      () =>
        `<div id="root">${body}</div>${initial}`,
    );
}
module.exports = { site, e, crumbs, renderDocument };
