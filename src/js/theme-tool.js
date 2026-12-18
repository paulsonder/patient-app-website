// The design system page: colour roles, the theme generator and the accessibility checker.
// The generator follows the app's own scripts/theme.ts, and the checks follow src/theme/check.ts,
// so a file made here passes or fails the app's tests in the same way.
import { argbFromHex, Blend, hexFromArgb, Hct, MaterialDynamicColors as C, SchemeTonalSpot, TonalPalette } from "@material/material-color-utilities";

const roleNames = [
  "primary", "onPrimary", "primaryContainer", "onPrimaryContainer", "secondary", "onSecondary", "secondaryContainer", "onSecondaryContainer",
  "tertiaryContainer", "onTertiaryContainer", "error", "errorContainer", "onErrorContainer", "successContainer", "onSuccessContainer",
  "primaryButton", "onPrimaryButton", "surface", "onSurface", "onSurfaceVariant", "surfaceContainer", "surfaceContainerLow",
  "surfaceContainerHigh", "surfaceContainerHighest", "outline", "outlineVariant",
];
const HEX = /^#?[0-9a-f]{6}$/i;
// "#7b1fa2", "7B1FA2" and the CSS shorthand "#7b1" all mean a colour; anything else doesn't.
const parseHex = (raw) => {
  const m = String(raw).trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(m)) return `#${m}`;
  if (/^[0-9a-f]{3}$/.test(m)) return `#${[...m].map((c) => c + c).join("")}`;
  return null;
};
// Up to five hex digits could still become a colour, so it isn't an error yet.
const stillTyping = (raw) => /^#?[0-9a-f]{0,5}$/i.test(String(raw).trim());
const SUCCESS_GREEN = argbFromHex("#2e7d32");
const LEVELS = [[0, "standard"], [0.5, "medium"], [1, "high"]];

// --- Contrast (WCAG 2.x), as in src/theme/contrast.ts -------------------------------------------
function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// --- Reading a theme file, as in src/theme/tokens.ts ------------------------------------------------
function readTheme(file) {
  const roles = (t) => {
    const out = {};
    for (const name of roleNames) {
      const v = file?.color?.[t]?.[name]?.$value;
      if (!v || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`color.${t}.${name} must be a colour like "#005eb8".`);
      out[name] = v.toLowerCase();
    }
    return out;
  };
  const avatars = (t) => Object.entries(file?.color?.avatar?.[t] ?? {}).map(([name, a]) => {
    const pair = [a?.background?.$value, a?.text?.$value];
    if (!pair.every((v) => v && /^#[0-9a-f]{6}$/i.test(v))) throw new Error(`color.avatar.${t}.${name} needs a background and a text colour.`);
    return pair.map((v) => v.toLowerCase());
  });
  const result = { themes: { light: roles("light"), dark: roles("dark") }, avatars: { light: avatars("light"), dark: avatars("dark") } };
  if (!result.avatars.light.length || result.avatars.light.length !== result.avatars.dark.length) throw new Error("Give the same avatar colours, at least one, for light and dark.");
  return result;
}

// --- Checks, as in src/theme/check.ts ----------------------------------------------------------------
function checkTheme(rules, themes, avatars) {
  const out = [];
  for (const t of ["light", "dark"]) {
    const roles = themes[t];
    for (const rule of ["text", "nonText"]) {
      const { minimum, pairs } = rules[rule];
      for (const [fg, bg] of pairs) {
        const ratio = contrast(roles[fg], roles[bg]);
        out.push({ theme: t, rule, fg: roles[fg], bg: roles[bg], label: `${fg} on ${bg}`, ratio, minimum, pass: ratio >= minimum });
      }
    }
    const { minimum, distinctFrom } = rules.avatar;
    const bgs = avatars[t].map((a) => a[0]);
    avatars[t].forEach(([bg, fg], i) => {
      const ratio = contrast(fg, bg);
      const clash = bgs.indexOf(bg) !== i || distinctFrom.some((r) => roles[r] === bg);
      out.push({ theme: t, rule: "avatar", fg, bg, index: i + 1, clash, label: `Avatar ${i + 1}${clash ? " (repeats another colour)" : ""}`, ratio, minimum, pass: ratio >= minimum && !clash });
    });
  }
  return out;
}

// --- Generating a theme, as in scripts/theme.ts --------------------------------------------------------
function generateRoles(source, dark, contrastLevel) {
  const s = new SchemeTonalSpot(Hct.fromInt(source), dark, contrastLevel);
  const hex = (c) => hexFromArgb(c.getArgb(s));
  const success = TonalPalette.fromInt(Blend.harmonize(SUCCESS_GREEN, source));
  return {
    primary: hex(C.primary), onPrimary: hex(C.onPrimary),
    primaryContainer: hex(C.primaryContainer), onPrimaryContainer: hex(C.onPrimaryContainer),
    secondary: hex(C.secondary), onSecondary: hex(C.onSecondary),
    secondaryContainer: hex(C.secondaryContainer), onSecondaryContainer: hex(C.onSecondaryContainer),
    tertiaryContainer: hex(C.tertiaryContainer), onTertiaryContainer: hex(C.onTertiaryContainer),
    error: hex(C.error), errorContainer: hex(C.errorContainer), onErrorContainer: hex(C.onErrorContainer),
    successContainer: hexFromArgb(success.tone(dark ? 30 : 90)), onSuccessContainer: hexFromArgb(success.tone(dark ? 90 : 10)),
    primaryButton: hex(C.primary), onPrimaryButton: hex(C.onPrimary),
    surface: hex(dark ? C.surface : C.surfaceContainer),
    surfaceContainer: hex(dark ? C.surfaceContainer : C.surfaceContainerLowest),
    surfaceContainerLow: hex(dark ? C.surfaceContainer : C.surfaceContainerLowest),
    surfaceContainerHigh: hex(C.surfaceContainerHigh), surfaceContainerHighest: hex(C.surfaceContainerHighest),
    onSurface: hex(C.onSurface), onSurfaceVariant: hex(C.onSurfaceVariant),
    outline: hex(C.outline), outlineVariant: hex(C.outlineVariant),
  };
}

function generateFile(seedHex, current, rules) {
  const source = argbFromHex(seedHex);
  const group = (r) => Object.fromEntries(roleNames.map((n) => [n, { $value: r[n] }]));
  const build = (level) => ({
    $description: current.$description,
    $extensions: { "org.patient-app.generator": { seed: hexFromArgb(source), scheme: "material-3-tonal-spot", contrastLevel: level, generated: new Date().toISOString().slice(0, 10) } },
    color: { $type: "color", light: group(generateRoles(source, false, level)), dark: group(generateRoles(source, true, level)), avatar: current.color.avatar },
  });
  let file, checks, levelName;
  for (const [value, name] of LEVELS) {
    file = build(value);
    const t = readTheme(file);
    checks = checkTheme(rules, t.themes, t.avatars);
    levelName = name;
    if (checks.every((c) => c.pass)) break;
  }
  return { file, checks, levelName };
}

// --- Rendering -----------------------------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Interface text comes from the page, in the page's language (see src/i18n/*.json, keys js.* and p.*).
const readJson = (id) => { try { return JSON.parse(document.getElementById(id)?.textContent || "{}"); } catch { return {}; } };
const S = typeof document !== "undefined" ? { ...readJson("strings"), ...readJson("preview-strings") } : {};
const T = (key, vars = {}) => (S[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);

function renderPreview(el, roles, avatars) {
  for (const n of roleNames) el.style.setProperty(`--p-${n}`, roles[n]);
  const av = avatars.slice(0, 3).map(([bg, fg], i) => `<i style="background:${bg};color:${fg}">${["JD", "LD", "GD"][i]}</i>`).join("");
  el.innerHTML = `
    <div class="p-title">${esc(T("p.myCare"))}</div>
    <div class="p-sub">${esc(T("p.from"))}</div>
    <div class="p-appt"><b>${esc(T("p.next"))}</b><span>${esc(T("p.date"))}</span></div>
    <div class="p-card">
      <div class="p-row"><span>${esc(T("p.hba1c"))}<small>${esc(T("p.labDate"))}</small></span><span class="p-chip p-high">${esc(T("p.high"))}</span></div>
      <div class="p-row"><span>${esc(T("p.allergy"))}<small>${esc(T("p.anaphylaxis"))}</small></span><span class="p-chip p-note">${esc(T("p.note"))}</span></div>
      <div class="p-row"><span>${esc(T("p.measles"))}<small>${esc(T("p.given"))}</small></span><span class="p-chip p-ok">${esc(T("p.done"))}</span></div>
    </div>
    <div class="p-avatars" aria-hidden="true">${av}</div>
    <span class="p-link">${esc(T("p.viewAll"))}</span>
    <span class="p-btn">${esc(T("p.continue"))}</span>`;
}

function renderChecks(el, checks) {
  const groups = [];
  for (const t of ["light", "dark"]) for (const r of ["text", "nonText", "avatar"]) {
    const items = checks.filter((c) => c.theme === t && c.rule === r);
    if (items.length) groups.push({ t, r, items });
  }
  el.innerHTML = groups.map(({ t, r, items }) => {
    const failed = items.filter((c) => !c.pass).length;
    const vars = { theme: T(t === "light" ? "js.light" : "js.dark"), rule: T(`js.rule.${r}`), n: items.length, failed };
    return `<details class="checks"${failed ? " open" : ""}>
      <summary>${esc(T(failed ? "js.groupFail" : "js.groupPass", vars))}</summary>
      <div class="table-wrap"><table class="check-table">
        <thead><tr><th scope="col">${esc(T("js.pair"))}</th><th scope="col">${esc(T("js.needs"))}</th><th scope="col">${esc(T("js.contrast"))}</th></tr></thead>
        <tbody>${items.map((c) => `<tr>
          <td><span class="pair" style="background:${c.bg};color:${c.fg}" aria-hidden="true">Aa</span><span dir="ltr">${esc(c.rule === "avatar" ? T("js.avatar", { i: c.index }) + (c.clash ? ` ${T("js.repeats")}` : "") : c.label)}</span></td>
          <td dir="ltr">${c.minimum}:1</td>
          <td><span class="tag ${c.pass ? "ok" : "bad"}"><span dir="ltr">${c.ratio.toFixed(2)}:1</span> ${esc(T(c.pass ? "js.pass" : "js.fail"))}</span></td>
        </tr>`).join("")}</tbody>
      </table></div>
    </details>`;
  }).join("");
}

function renderVerdict(checks, levelName, source, themes) {
  const failed = checks.filter((c) => !c.pass).length;
  const v = $("#verdict");
  v.className = `verdict ${failed ? "fail" : "pass"}`;
  const where = source === "upload" ? T("js.yourFile") : T("js.builtAt", { level: T(`js.level.${levelName}`) });
  const title = failed ? T("js.failTitle", { failed, n: checks.length }) : T("js.passTitle", { n: checks.length });
  const body = failed ? T(source === "upload" ? "js.failUpload" : "js.failGenerated") : T("js.passBody");
  v.innerHTML = `<strong>${esc(title)}</strong><span>${esc(where)} ${esc(body)}</span>`;
}

// Your colour next to the colours the app will use, with contrast against each theme's background,
// so it's clear the brand colour is adjusted rather than used as typed.
function renderAdjust(seed, themes) {
  const box = $("#adjust");
  if (!seed) { box.hidden = true; return; }
  const lightBg = themes.light.surfaceContainer, darkBg = themes.dark.surface;
  const fill = (key, vars) => {
    const marks = {}; let i = 1;
    const plain = Object.fromEntries(Object.entries(vars).map(([k, v]) => { const m = String.fromCharCode(i++); marks[m] = v; return [k, m]; }));
    let out = esc(T(key, plain));
    for (const [m, html] of Object.entries(marks)) out = out.replace(m, html);
    return out;
  };
  const note = (key, fg, bg) => {
    const r = contrast(fg, bg);
    return fill(key, { ratio: `<span dir="ltr">${r.toFixed(1)}:1</span>` }) + (r < 4.5 ? `, <em class="low">${esc(T("js.adjust.low"))}</em>` : "");
  };
  const row = (hex, label, notes) => `<div class="adjust-row">
      <span class="adjust-swatch" style="background:${hex}"></span>
      <div><b>${esc(T(label))}</b> <span dir="ltr" class="mono-hex">${hex}</span>${notes.map((n) => `<span class="adjust-note">${n}</span>`).join("")}</div>
    </div>`;
  const same = seed === themes.light.primary && seed === themes.dark.primary;
  box.hidden = false;
  box.innerHTML = `<h3 class="adjust-title">${esc(T(same ? "js.adjust.titleSame" : "js.adjust.title"))}</h3>
    <p class="adjust-body">${esc(T("js.adjust.body"))}</p>
    ${row(seed, "js.adjust.yours", [note("js.adjust.onLight", seed, lightBg), note("js.adjust.onDark", seed, darkBg)])}
    ${row(themes.light.primary, "js.adjust.light", [note("js.adjust.onLight", themes.light.primary, lightBg)])}
    ${row(themes.dark.primary, "js.adjust.dark", [note("js.adjust.onDark", themes.dark.primary, darkBg)])}`;
}

function renderPending() {
  const v = $("#verdict");
  v.className = "verdict pending";
  v.innerHTML = `<span>${esc(T("js.enterValid"))}</span>`;
}

const swatchPairs = [
  ["primary", "onPrimary"], ["primaryContainer", "onPrimaryContainer"], ["secondary", "onSecondary"],
  ["secondaryContainer", "onSecondaryContainer"], ["tertiaryContainer", "onTertiaryContainer"], ["errorContainer", "onErrorContainer"],
  ["successContainer", "onSuccessContainer"], ["primaryButton", "onPrimaryButton"], ["surface", "onSurface"],
  ["surfaceContainer", "onSurface"], ["surfaceContainerHigh", "onSurface"], ["surfaceContainerHighest", "onSurfaceVariant"],
  ["surfaceContainerLow", "error"], ["surfaceContainerLow", "outline"],
];
function renderSwatches(roles) {
  $("#swatches").innerHTML = swatchPairs.map(([bg, fg]) => `
    <div class="swatch" style="background:${roles[bg]};color:${roles[fg]}">
      <b>${bg}</b>
      <div><div>${fg}</div><span>${roles[bg]} / ${roles[fg]}, ${contrast(roles[fg], roles[bg]).toFixed(1)}:1</span></div>
    </div>`).join("");
}

async function main() {
  const [current, rules] = await Promise.all(["/data/theme.json", "/data/contrast-rules.json"].map((u) => fetch(u).then((r) => r.json())));
  const appTheme = readTheme(current);

  // Colour roles
  renderSwatches(appTheme.themes.light);
  document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderSwatches(appTheme.themes[b.dataset.mode]);
  }));

  // Generator
  let latest = null;
  const hint = $("#seed-hint").textContent;
  const hintInvalid = $("#seed-hint").dataset.invalid || hint;
  const show = (themes, avatars, checks, levelName, source) => {
    renderPreview($('[data-preview="light"]'), themes.light, avatars.light);
    renderPreview($('[data-preview="dark"]'), themes.dark, avatars.dark);
    renderChecks($("#checks"), checks);
    renderVerdict(checks, levelName, source, themes);
  };
  const hexIn = $("#seed-hex");
  // A value that isn't a colour (yet): keep the last preview, but don't offer a stale download.
  const unsettled = (isError) => {
    if (isError) { hexIn.setAttribute("aria-invalid", "true"); $("#seed-hint").textContent = hintInvalid; }
    else { hexIn.removeAttribute("aria-invalid"); $("#seed-hint").textContent = hint; }
    $("#download").disabled = true;
    latest = null;
    renderPending();
    renderAdjust(null);
  };
  const generate = (seed) => {
    hexIn.removeAttribute("aria-invalid");
    $("#seed-hint").textContent = hint;
    $("#seed-picker").value = seed;
    $("#cmd-seed").textContent = seed;
    $("#upload-hint").textContent = uploadHint;
    document.querySelectorAll(".presets button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.seed === seed)));
    const { file, checks, levelName } = generateFile(seed, current, rules);
    latest = { file, seed };
    const t = readTheme(file);
    show(t.themes, t.avatars, checks, levelName, "generator");
    renderAdjust(seed, t.themes);
    $("#download").disabled = false;
  };
  const uploadHint = $("#upload-hint").textContent;
  // While typing: update as soon as there are six digits, flag only what can't become a colour.
  hexIn.addEventListener("input", () => {
    const v = hexIn.value;
    if (HEX.test(v.trim())) generate(parseHex(v));
    else unsettled(!stillTyping(v));
  });
  // On leaving the field or pressing Enter: accept the 3-digit shorthand, flag anything else.
  const commit = () => {
    const seed = parseHex(hexIn.value);
    if (seed) { hexIn.value = seed; generate(seed); } else unsettled(true);
  };
  hexIn.addEventListener("change", commit);
  $("#tool-form").addEventListener("submit", (e) => { e.preventDefault(); commit(); });
  // Some browsers only fire "change" from the native colour picker, others "input" as you drag.
  for (const type of ["input", "change"]) {
    $("#seed-picker").addEventListener(type, (e) => { hexIn.value = e.target.value; generate(e.target.value.toLowerCase()); });
  }
  document.querySelectorAll(".presets button").forEach((b) => b.addEventListener("click", () => { hexIn.value = b.dataset.seed; generate(b.dataset.seed); }));
  $("#download").addEventListener("click", () => {
    if (!latest) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(latest.file, null, 2) + "\n"], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "theme.json" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Checking an uploaded file
  $("#upload").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const t = readTheme(JSON.parse(await f.text()));
      const checks = checkTheme(rules, t.themes, t.avatars);
      latest = null;
      $("#download").disabled = true;
      document.querySelectorAll(".presets button").forEach((b) => b.setAttribute("aria-pressed", "false"));
      $("#upload-hint").textContent = T("js.showing", { file: f.name });
      show(t.themes, t.avatars, checks, "", "upload");
      renderAdjust(null);
    } catch (err) {
      $("#upload-hint").textContent = err instanceof SyntaxError ? T("js.notJson", { file: f.name }) : T("js.cantRead", { file: f.name, error: err.message });
    }
  });

  generate(parseHex(hexIn.value) ?? "#005eb8");
}

if (typeof document !== "undefined") {
  main().catch((err) => {
    $("#verdict").className = "verdict fail";
    $("#verdict").innerHTML = `<strong>${esc(T("js.startFail"))}</strong><span>${esc(err.message)}. ${esc(T("js.reload"))}</span>`;
  });
}

// Exported so tests can compare the results with the app's own script.
export { contrast, readTheme, checkTheme, generateFile };
