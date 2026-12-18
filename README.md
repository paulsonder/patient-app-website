# Patient App website

The marketing website for [Patient App](https://github.com/paulsonder/patient-app-web), an open-source patient app for any FHIR server.

It's a static site: plain HTML, CSS and one small script, with no CMS and no backend. The built pages are committed, so any static host can serve the repository as it is.

| Page | File |
| --- | --- |
| Home | `index.html` |
| Features | `features.html` |
| Design system, with the theme generator and accessibility checker | `design-system.html` |
| Install and connect | `install.html` |

## Editing

Edit the pages in `src/pages/` and the shared header and footer in `src/partials/`, then build:

```bash
npm install
npm run build   # writes the pages, tokens.css and the theme tool script
npm start       # http://localhost:8080
```

| Path | What it is |
| --- | --- |
| `src/pages/*.html` | Page sources. `{{header:page}}`, `{{footer}}` and `{{icon:name}}` are filled in by `scripts/build.mjs`. |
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
