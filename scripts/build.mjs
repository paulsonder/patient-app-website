// Builds the static pages in every language: src/pages/*.html → *.html (English) and
// <code>/*.html for the other languages in src/i18n/languages.json.
//
// Placeholders in the page sources and partials:
//   {{t:key}}             text from src/i18n/<code>.json, falling back to English
//   {{head:titleKey:descriptionKey}}   the shared <head> contents
//   {{header:page}}       the header, with that page marked as current
//   {{footer}}            the footer
//   {{icon:name}}         an inline Material Symbols icon from assets/icons/
//   {{shot:name:altKey}}  an app screenshot that switches to its dark version with the theme
//                         (add :invert to show the other theme, :eager to skip lazy loading)
//   {{base}}              the language's path prefix: "" for English, "/fr" for French
//   {{strings:prefix}}    the strings whose keys start with prefix, as JSON, for scripts
//   {{newslist}}          the news articles in src/news/, newest first (news page)
//
// News articles in src/news/*.html become news/<slug>.html through src/templates/article.html.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(`${root}${p}`, "utf8");
const languages = JSON.parse(read("src/i18n/languages.json"));
const en = JSON.parse(read("src/i18n/en.json"));
const partials = { header: read("src/partials/header.html"), footer: read("src/partials/footer.html"), head: read("src/partials/head.html") };
const pages = readdirSync(`${root}src/pages`).filter((f) => f.endsWith(".html"));
const SITE = "https://patient-app-website.vercel.app";

const icon = (name) => read(`assets/icons/${name}.svg`)
  .replace("<svg ", `<svg class="icon icon-${name}" aria-hidden="true" focusable="false" `)
  .replace(/ width="\d+"| height="\d+"/g, "");

const SHOTS = {
  "m-care": ["md-care", 780, 1688], "m-trend": ["md-trend", 780, 1688], "m-wallet": ["md-wallet", 780, 1688],
  "m-ar": ["md-ar", 780, 1688], "md-care": ["m-care", 780, 1688], "d-care": ["dd-care", 2560, 1600],
};
const shot = (name, alt, opts) => {
  const [other, w, h] = SHOTS[name];
  const invert = opts.includes("invert");
  const [light, dark] = invert ? [other, name] : [name, other];
  return `<picture><source srcset="/assets/img/app-${dark}.webp" media="(prefers-color-scheme: dark)" data-theme-source="dark">` +
    `<img src="/assets/img/app-${light}.webp" width="${w}" height="${h}" alt="${alt}"${opts.includes("eager") ? "" : ' loading="lazy"'}></picture>`;
};

// News articles: src/news/<slug>.html, a short header (title, date, summary) then the HTML body.
// They're written in English; other languages show them with translated page chrome and a note.
const readFolder = (dir, file = (f) => /^[\w-]+\.html$/.test(f)) => readdirSync(`${root}${dir}`).filter(file).map((f) => {
  const [, head, body] = read(`${dir}/${f}`).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = Object.fromEntries(head.split("\n").map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  return { slug: f.replace(/\.html$/, ""), ...meta, body: body.trim() };
});
const articles = readFolder("src/news").sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
// Pages such as Get involved and Privacy: src/docs/<slug>.html becomes /<slug>, in English with translated chrome.
const docs = readFolder("src/docs");
// Translations sit beside the English page as <slug>.<code>.html; a language without one shows English.
const docTranslations = new Map(readFolder("src/docs", (f) => /^[\w-]+\.[a-z]{2}\.html$/.test(f)).map((d) => [d.slug, d]));
const docTemplate = read("src/templates/doc.html");
const articleTemplate = read("src/templates/article.html");
mkdirSync(`${root}news`, { recursive: true });

// On English pages only: a first-time visitor whose browser prefers another language the site has
// is sent to the same page in that language. Choosing a language in the menu saves it (site.js),
// and from then on nobody is redirected. English in the browser's list before any other wins.
const others = languages.filter((l) => l.code !== "en").map((l) => l.code);
const langDetect = `<script>(function () {
    try { if (localStorage.getItem("lang")) return; } catch (e) { return; }
    var have = ${JSON.stringify(others)}, prefs = navigator.languages || [navigator.language];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i] || "").toLowerCase().split("-")[0];
      if (code === "en") return;
      if (have.indexOf(code) > -1) { location.replace("/" + code + location.pathname + location.search + location.hash); return; }
    }
  })();</script>`;

const missing = new Map(); // language → keys shown in English
for (const lang of languages) {
  const dict = lang.code === "en" ? en : JSON.parse(read(`src/i18n/${lang.code}.json`));
  const base = lang.code === "en" ? "" : `/${lang.code}`;
  const t = (key) => {
    if (dict[key] != null) return dict[key];
    if (en[key] == null) throw new Error(`No English text for "${key}"`);
    if (!missing.has(lang.code)) missing.set(lang.code, new Set());
    missing.get(lang.code).add(key);
    return en[key];
  };
  const attr = (s) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/"/g, "&quot;");
  // Western digits and the Gregorian calendar everywhere, as in the app.
  const dateLabel = (iso) => new Intl.DateTimeFormat(`${lang.tag}-u-nu-latn-ca-gregory`, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const inEnglish = lang.code === "en" ? "" : ' lang="en" dir="ltr"';
  if (base) mkdirSync(`${root}${lang.code}/news`, { recursive: true });

  // Open Graph and X card tags, so links shared in chats and social posts show a title, text and image.
  const ogLocale = (l) => l.tag.replace("-", "_");
  const social = ({ title, description, slug, image, imageAlt, article }) => {
    const url = `${SITE}${base}/${slug}`;
    const tags = [
      // An article's text is the same English in every language, so its copies point to the English page.
      `<link rel="canonical" href="${article ? `${SITE}/${slug}` : url}">`,
      `<meta property="og:type" content="${article ? "article" : "website"}">`,
      `<meta property="og:site_name" content="Patient App">`,
      `<meta property="og:title" content="${title}">`,
      `<meta property="og:description" content="${description}">`,
      `<meta property="og:url" content="${url}">`,
      `<meta property="og:locale" content="${ogLocale(lang)}">`,
      ...languages.filter((l) => l.code !== lang.code).map((l) => `<meta property="og:locale:alternate" content="${ogLocale(l)}">`),
      `<meta property="og:image" content="${SITE}/assets/img/og/${image}.png">`,
      `<meta property="og:image:type" content="image/png">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="${imageAlt}">`,
      ...(article ? [`<meta property="article:published_time" content="${article.date}">`, `<meta property="article:section" content="News">`] : []),
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${title}">`,
      `<meta name="twitter:description" content="${description}">`,
      `<meta name="twitter:image" content="${SITE}/assets/img/og/${image}.png">`,
      `<meta name="twitter:image:alt" content="${imageAlt}">`,
    ];
    return tags.join("\n  ");
  };

  const render = (source, slug, out, label, head) => {
    const langLinks = languages.map((l) => {
      const href = `${l.code === "en" ? "" : `/${l.code}`}/${slug}`;
      return `<li><a href="${href}" lang="${l.tag}" hreflang="${l.tag}" data-lang="${l.code}"${l.code === lang.code ? ' aria-current="true"' : ""}>${l.name}</a></li>`;
    }).join("");
    const alternates = languages.map((l) => `<link rel="alternate" hreflang="${l.tag}" href="${SITE}${l.code === "en" ? "" : `/${l.code}`}/${slug}">`).join("\n  ") +
      `\n  <link rel="alternate" hreflang="x-default" href="${SITE}/${slug}">`;
    const fillHead = (title, desc) => {
      const plain = title.replace(/&nbsp;/g, " ");
      // The share title drops the " · Patient App" suffix: og:site_name already says it.
      const shareTitle = attr(plain.replace(/ · Patient App$/, ""));
      const tags = social({ title: shareTitle, description: attr(desc), slug, image: head?.image ?? "site", imageAlt: attr(head?.imageAlt ?? t("og.siteAlt")), article: head?.article });
      return partials.head.replace("{{title}}", plain).replace("{{social}}", () => tags).replace("{{description}}", attr(desc)).replace("{{alternates}}", alternates);
    };

    let html = source
      .replace("{{head:raw}}", () => fillHead(head.title, head.description))
      .replace(/\{\{head:([\w.]+):([\w.]+)\}\}/, (_, title, desc) => fillHead(t(title), t(desc)))
      .replace(/\{\{header:([\w-]+)\}\}/, (_, page) => partials.header.replace(new RegExp(`(data-page="${page}")`), '$1 aria-current="page"'))
      .replace("{{footer}}", partials.footer)
      .replace("{{langlinks}}", langLinks)
      .replace("{{langdetect}}", () => base ? "" : langDetect)
      .replace(/\{\{langname\}\}/g, lang.name)
      .replace("{{newsnote}}", () => lang.code === "en" ? "" : `<p class="news-note">${t("news.inEnglish")}</p>`)
      .replace("{{newslist}}", () => articles.map((a) => `
      <li><time datetime="${a.date}">${dateLabel(a.date)}</time><div><h3 class="h3"${inEnglish}><a href="{{base}}/news/${a.slug}">${a.title}</a></h3><p${inEnglish}>${a.summary}</p></div></li>`).join(""))
      .replace(/\{\{strings:([\w.]+)\}\}/g, (_, prefix) => JSON.stringify(Object.fromEntries(Object.keys(en).filter((k) => k.startsWith(prefix)).map((k) => [k, t(k)]))).replace(/</g, "\\u003c"))
      .replace(/\{\{shot:([\w-]+):([\w.]+)((?::\w+)*)\}\}/g, (_, name, alt, opts) => shot(name, attr(t(alt)), opts))
      .replace(/\{\{attr:([\w.]+)\}\}/g, (_, key) => attr(t(key)))
      .replace(/\{\{t:([\w.]+)\}\}/g, (_, key) => t(key))
      .replace(/\{\{icon:([\w_]+)\}\}/g, (_, name) => icon(name))
      .replace(/\{\{base\}\}/g, base)
      .replace("{{lang}}", lang.tag)
      .replace("{{dir}}", lang.dir ?? "ltr")
      // Links to the demo and GitHub open in a new tab, with a note for screen readers.
      .replace(/<a ([^>]*href="https:\/\/(?:github\.com|patient-app-web\.vercel\.app)[^"]*"[^>]*)>([\s\S]*?)<\/a>/g, (whole, attrs, text) =>
        /target=/.test(attrs) ? whole : `<a ${attrs} target="_blank" rel="noopener">${text}<span class="visually-hidden"> (${t("a11y.newTab")})</span></a>`);
    const leftover = html.match(/\{\{[^}]+\}\}/);
    if (leftover) throw new Error(`${lang.code}/${out}: unfilled placeholder ${leftover[0]}`);
    writeFileSync(`${root}${base ? `${lang.code}/` : ""}${out}`, `<!-- Built from ${label} and src/i18n/${lang.code}.json by scripts/build.mjs. Edit those, then run npm run build. -->\n${html}`);
  };

  for (const file of pages) render(read(`src/pages/${file}`), file === "index.html" ? "" : file.replace(/\.html$/, ""), file, `src/pages/${file}`);
  for (const english of docs) {
    const translated = lang.code === "en" ? null : docTranslations.get(`${english.slug}.${lang.code}`);
    const d = translated ?? english;
    const page = docTemplate.replace(/\{\{article:(lang|title|summary|note|body)\}\}/g, (_, k) => ({
      lang: translated ? "" : inEnglish, title: d.title, summary: d.summary, body: d.body,
      note: lang.code === "en" || translated ? "" : `<p class="news-note" lang="${lang.tag}" dir="${lang.dir ?? "ltr"}">${t("docs.inEnglish")}</p>`,
    })[k]);
    const source = translated ? `src/docs/${english.slug}.${lang.code}.html` : `src/docs/${english.slug}.html`;
    render(page, english.slug, `${english.slug}.html`, source, { title: `${d.title} · Patient App`, description: d.summary });
  }
  for (const a of articles) {
    // Article text may contain {{base}}; the rest of the template is filled by render().
    const page = articleTemplate
      .replace(/\{\{article:(date|dateLabel|lang|title|summary|note|body)\}\}/g, (_, k) => ({
        date: a.date, dateLabel: dateLabel(a.date), lang: inEnglish, title: a.title, summary: a.summary, body: a.body,
        note: lang.code === "en" ? "" : `<p class="news-note" lang="${lang.tag}" dir="${lang.dir ?? "ltr"}">${t("news.inEnglish")}</p>`,
      })[k]);
    render(page, `news/${a.slug}`, `news/${a.slug}.html`, `src/news/${a.slug}.html`, { title: `${a.title} · Patient App`, description: a.summary, image: `news-${a.slug}`, imageAlt: `“${a.title}”, beside the app’s My care screen on a phone.`, article: a });
  }
}
// Sitemap with every page in every language, robots.txt, and an RSS feed of the news.
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugs = [
  ...pages.filter((f) => f !== "404.html").map((f) => (f === "index.html" ? "" : f.replace(/\.html$/, ""))),
  ...docs.map((d) => d.slug),
  ...articles.map((a) => `news/${a.slug}`),
];
const href = (code, slug) => `${SITE}${code === "en" ? "" : `/${code}`}/${slug}`;
writeFileSync(`${root}sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${slugs.flatMap((slug) => languages.map((l) => `  <url>
    <loc>${href(l.code, slug)}</loc>
${languages.map((o) => `    <xhtml:link rel="alternate" hreflang="${o.tag}" href="${href(o.code, slug)}"/>`).join("\n")}
    <xhtml:link rel="alternate" hreflang="x-default" href="${href("en", slug)}"/>
  </url>`)).join("\n")}
</urlset>
`);
writeFileSync(`${root}robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
const rfc822 = (iso) => new Date(`${iso}T09:00:00Z`).toUTCString();
const absolute = (html) => html.replace(/\{\{base\}\}/g, SITE).replace(/(href|src)="\//g, `$1="${SITE}/`);
writeFileSync(`${root}news/feed.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>Patient App news</title>
    <link>${SITE}/news</link>
    <description>${xml(en["news.description"])}</description>
    <language>en</language>
    <atom:link href="${SITE}/news/feed.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${rfc822(articles[0].date)}</lastBuildDate>
${articles.map((a) => `    <item>
      <title>${xml(a.title)}</title>
      <link>${SITE}/news/${a.slug}</link>
      <guid isPermaLink="true">${SITE}/news/${a.slug}</guid>
      <pubDate>${rfc822(a.date)}</pubDate>
      <description>${xml(a.summary)}</description>
      <content:encoded><![CDATA[${absolute(a.body)}]]></content:encoded>
    </item>`).join("\n")}
  </channel>
</rss>
`);

console.log(`Built ${pages.length} pages, ${docs.length} documents and ${articles.length} articles in ${languages.length} languages, plus sitemap.xml, robots.txt and news/feed.xml.`);
for (const [code, keys] of missing) console.log(`  ${code}: ${keys.size} strings not translated yet, shown in English`);
