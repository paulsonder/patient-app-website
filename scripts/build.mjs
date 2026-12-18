// Builds the static pages: src/pages/*.html → *.html at the top of the repo.
// It only fills in the shared header and footer and inlines Material Symbols icons, so the output
// is plain HTML that any static host can serve. Run `npm run build` after editing src/.
//
//   {{header:features}}   the header, with "features" marked as the current page
//   {{footer}}            the footer
//   {{icon:wallet}}       an inline Material Symbols (outlined, 400) icon from assets/icons/
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(`${root}${p}`, "utf8");
const header = read("src/partials/header.html");
const footer = read("src/partials/footer.html");

const icon = (name) =>
  read(`assets/icons/${name}.svg`)
    .replace("<svg ", `<svg class="icon" aria-hidden="true" focusable="false" `)
    .replace(/ width="\d+"| height="\d+"/g, "");

for (const file of readdirSync(`${root}src/pages`).filter((f) => f.endsWith(".html"))) {
  const html = read(`src/pages/${file}`)
    .replace(/\{\{header:(\w[\w-]*)\}\}/, (_, page) =>
      header.replace(new RegExp(`(href="[^"]*" data-page="${page}")`), '$1 aria-current="page"'))
    .replace("{{footer}}", footer)
    .replace(/\{\{icon:([\w_]+)\}\}/g, (_, name) => icon(name));
  writeFileSync(`${root}${file}`, `<!-- Built from src/pages/${file} by scripts/build.mjs. Edit that file, then run npm run build. -->\n${html}`);
  console.log(`Built ${file}`);
}
