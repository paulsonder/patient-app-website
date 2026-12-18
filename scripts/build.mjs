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
  if (base) mkdirSync(`${root}${lang.code}`, { recursive: true });

  for (const file of pages) {
    const slug = file === "index.html" ? "" : file.replace(/\.html$/, "");
    const langLinks = languages.map((l) => {
      const href = `${l.code === "en" ? "" : `/${l.code}`}/${slug}`;
      return `<li><a href="${href}" lang="${l.tag}" hreflang="${l.tag}"${l.code === lang.code ? ' aria-current="true"' : ""}>${l.name}</a></li>`;
    }).join("");
    const alternates = languages.map((l) => `<link rel="alternate" hreflang="${l.tag}" href="${SITE}${l.code === "en" ? "" : `/${l.code}`}/${slug}">`).join("\n  ") +
      `\n  <link rel="alternate" hreflang="x-default" href="${SITE}/${slug}">`;

    let html = read(`src/pages/${file}`)
      .replace(/\{\{head:([\w.]+):([\w.]+)\}\}/, (_, title, desc) => partials.head.replace("{{title}}", t(title).replace(/&nbsp;/g, " ")).replace("{{description}}", attr(t(desc))).replace("{{alternates}}", alternates))
      .replace(/\{\{header:([\w-]+)\}\}/, (_, page) => partials.header.replace(new RegExp(`(data-page="${page}")`), '$1 aria-current="page"'))
      .replace("{{footer}}", partials.footer)
      .replace("{{langlinks}}", langLinks)
      .replace(/\{\{langname\}\}/g, lang.name)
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
    if (leftover) throw new Error(`${lang.code}/${file}: unfilled placeholder ${leftover[0]}`);
    writeFileSync(`${root}${base ? `${lang.code}/` : ""}${file}`, `<!-- Built from src/pages/${file} and src/i18n/${lang.code}.json by scripts/build.mjs. Edit those, then run npm run build. -->\n${html}`);
  }
}
console.log(`Built ${pages.length} pages in ${languages.length} languages.`);
for (const [code, keys] of missing) console.log(`  ${code}: ${keys.size} strings not translated yet, shown in English`);
