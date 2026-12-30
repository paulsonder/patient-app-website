# Patient App website

The marketing website for [Patient App](https://github.com/paulsonder/patient-app-web), an open-source patient app for any FHIR server.

It's a static site: plain HTML, CSS and one small script, with no CMS and no backend. The built pages are committed, so any static host can serve the repository as it is.

| Page | File |
| --- | --- |
| Home | `index.html` |
| Features | `features.html` |
| Design system, with the theme generator and accessibility checker | `design-system.html` |
| Install and connect | `install.html` |

## Languages and themes

The site is in the app's 18 languages. English is at the root and every other language has its own folder (`/de/`, `/ar/` and so on), with a language menu in the header. On a first visit to an English page, visitors whose browser prefers another of these languages (before English) are taken to the same page in that language. Choosing a language from the menu is remembered in the browser, and from then on nobody is redirected. Arabic, Persian and Urdu are laid out right to left. Screenshots of the app stay in English.

Visitors can switch between light and dark in the header; by default the site follows their device. App screenshots switch with it.

The translations were written for this site and should be reviewed by native speakers, especially the medical wording, before launch. Wording for the app's own screens (My care, Wallet and so on) is taken from the app's translations so the two match.

## Editing

Edit the pages in `src/pages/` and the shared header and footer in `src/partials/`, then build:

```bash
npm install
npm run build   # writes the pages, tokens.css and the theme tool script
npm start       # http://localhost:8080
```

| Path | What it is |
| --- | --- |
| `src/pages/*.html` | Page templates. Text is `{{t:key}}`; `scripts/build.mjs` fills it in from `src/i18n/` for each language. |
| `src/news/*.html` | News articles, in English. A short header (`title`, `date` as YYYY-MM-DD, `summary`) between `---` lines, then the HTML body. The build adds each one to the news page, newest first, and makes `news/<file name>` in every language, with the page around it translated. |
| `src/templates/article.html` | The layout for a news article |
| `src/docs/*.html`, `src/templates/doc.html` | Pages such as Get involved, Questions, Accessibility and Privacy, in English. Same header as news articles (`title`, `summary`); each becomes `/<file name>` in every language, linked from the footer. A translation sits beside it as `<file name>.<code>.html` (Get involved has all 17); languages without one show the English page with a note. |
| `sitemap.xml`, `robots.txt`, `news/feed.xml` | Made by the build: every page in every language with its alternates, and an RSS feed of the news. They use the address in `SITE` at the top of `scripts/build.mjs`; change it there if the site moves to its own domain. |
| `assets/img/og/` | Share images for link previews (1200×630): `site.png` for the pages and `news-<slug>.png` for each article. Remake them with `python3 scripts/og-images.py` after adding an article or changing a title. The build adds the Open Graph and X card tags to every page. |
| `src/i18n/en.json` | English text. Add a key here first; other languages fall back to English until translated, and the build lists what's missing. |
| `src/i18n/<code>.json`, `src/i18n/languages.json` | Translations and the language list (same codes as the app) |
| `assets/css/site.css` | Layout and type: a 12-column grid, Noto Sans, Material 3 controls |
| `assets/css/tokens.css` | Colour roles, generated from `data/theme.json`. Don't edit by hand. |
| `src/js/theme-tool.js` | The design system page's generator and checker, bundled to `assets/js/theme-tool.js` |
| `data/theme.json`, `data/contrast-rules.json` | Copies of the app's colour file and accessibility rules |

## Keeping the colours in step with the app

The site uses the app's own Material 3 colour roles. When the app's theme changes, copy it in and rebuild:

```bash
npm run tokens -- ../patient-app-web/src/theme/theme.json
npm run build
```

The theme generator follows the app's `scripts/theme.ts`, and the checks follow `src/theme/check.ts`. For the same brand colour, the file it downloads is identical to the one `npm run theme` writes in the app (apart from the date).

## Hosting

Serve the repository root. Pages link to clean URLs such as `/features`, which Vercel (with the included `vercel.json`), Netlify and GitHub Pages serve from `features.html`.

## Licence

MPL 2.0, like the app.
