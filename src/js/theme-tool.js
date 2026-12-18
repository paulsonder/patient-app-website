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
      out.push({ theme: t, rule: "avatar", fg, bg, label: `Avatar ${i + 1}${clash ? " (repeats another colour)" : ""}`, ratio, minimum, pass: ratio >= minimum && !clash });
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
const ruleNames = { text: "Text and icons", nonText: "Outlines and the main button", avatar: "Avatar initials" };

function renderPreview(el, roles, avatars) {
  for (const n of roleNames) el.style.setProperty(`--p-${n}`, roles[n]);
  const av = avatars.slice(0, 3).map(([bg, fg], i) => `<i style="background:${bg};color:${fg}">${["JD", "LD", "GD"][i]}</i>`).join("");
  el.innerHTML = `
    <div class="p-title">My care</div>
    <div class="p-sub">John Doe, from Demo District Hospital</div>
    <div class="p-appt"><b>Next appointment</b><span>Mon, Dec 21, 10:00 AM</span></div>
    <div class="p-card">
      <div class="p-row"><span>HbA1c 7.2 %<small>Lab result, Dec 8</small></span><span class="p-chip p-high">High</span></div>
      <div class="p-row"><span>Penicillin allergy<small>Anaphylaxis</small></span><span class="p-chip p-note">Note</span></div>
      <div class="p-row"><span>Measles vaccine<small>Given Mar 2, 2026</small></span><span class="p-chip p-ok">Done</span></div>
    </div>
    <div class="p-avatars" aria-hidden="true">${av}</div>
    <span class="p-link">View all results</span>
    <span class="p-btn">Continue</span>`;
}

function renderChecks(el, checks) {
  const groups = [];
  for (const t of ["light", "dark"]) for (const r of ["text", "nonText", "avatar"]) {
    const items = checks.filter((c) => c.theme === t && c.rule === r);
    if (items.length) groups.push({ t, r, items });
  }
  el.innerHTML = groups.map(({ t, r, items }) => {
    const failed = items.filter((c) => !c.pass).length;
    return `<details class="checks"${failed ? " open" : ""}>
      <summary>${t === "light" ? "Light" : "Dark"}: ${ruleNames[r]}, ${failed ? `${failed} of ${items.length} fail` : `all ${items.length} pass`}</summary>
      <div class="table-wrap"><table class="check-table">
        <thead><tr><th scope="col">Pair</th><th scope="col">Needs</th><th scope="col">Contrast</th></tr></thead>
        <tbody>${items.map((c) => `<tr>
          <td><span class="pair" style="background:${c.bg};color:${c.fg}" aria-hidden="true">Aa</span>${esc(c.label)}</td>
          <td>${c.minimum}:1</td>
          <td><span class="tag ${c.pass ? "ok" : "bad"}">${c.ratio.toFixed(2)}:1 ${c.pass ? "Pass" : "Fail"}</span></td>
        </tr>`).join("")}</tbody>
      </table></div>
    </details>`;
  }).join("");
}

function renderVerdict(checks, levelName, source) {
  const failed = checks.filter((c) => !c.pass).length;
  const v = $("#verdict");
  v.className = `verdict ${failed ? "fail" : "pass"}`;
  const where = source === "upload" ? "Your file" : `Built at Material 3 ${levelName} contrast`;
  v.innerHTML = failed
    ? `<strong>${failed} of ${checks.length} checks fail</strong><span>${where}. ${source === "upload" ? "Fix the colours listed as failing, then check the file again." : "Try a darker or more saturated colour, or download it anyway and fix the failing colours by hand."}</span>`
    : `<strong>All ${checks.length} checks pass</strong><span>${where}. This theme is ready to use in the app.</span>`;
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
  const show = (themes, avatars, checks, levelName, source) => {
    renderPreview($('[data-preview="light"]'), themes.light, avatars.light);
    renderPreview($('[data-preview="dark"]'), themes.dark, avatars.dark);
    renderChecks($("#checks"), checks);
    renderVerdict(checks, levelName, source);
  };
  const generate = (raw) => {
    const hexIn = $("#seed-hex");
    if (!HEX.test(raw.trim())) { hexIn.setAttribute("aria-invalid", "true"); $("#seed-hint").textContent = "Enter 6 hex digits, such as #005eb8."; return; }
    const seed = `#${raw.trim().replace("#", "").toLowerCase()}`;
    hexIn.removeAttribute("aria-invalid");
    $("#seed-hint").textContent = "A hex colour, such as #005eb8.";
    $("#seed-picker").value = seed;
    $("#cmd-seed").textContent = seed;
    document.querySelectorAll(".presets button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.seed === seed)));
    const { file, checks, levelName } = generateFile(seed, current, rules);
    latest = { file, seed };
    const t = readTheme(file);
    show(t.themes, t.avatars, checks, levelName, "generator");
    $("#download").disabled = false;
  };
  $("#seed-picker").addEventListener("input", (e) => { $("#seed-hex").value = e.target.value; generate(e.target.value); });
  $("#seed-hex").addEventListener("input", (e) => { if (HEX.test(e.target.value.trim())) generate(e.target.value); });
  $("#seed-hex").addEventListener("change", (e) => generate(e.target.value));
  $("#tool-form").addEventListener("submit", (e) => { e.preventDefault(); generate($("#seed-hex").value); });
  document.querySelectorAll(".presets button").forEach((b) => b.addEventListener("click", () => { $("#seed-hex").value = b.dataset.seed; generate(b.dataset.seed); }));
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
      $("#upload-hint").textContent = `Showing ${f.name}. Change the brand colour to go back to the generator.`;
      show(t.themes, t.avatars, checks, "", "upload");
    } catch (err) {
      $("#upload-hint").textContent = `${f.name} can’t be read: ${err instanceof SyntaxError ? "it isn’t valid JSON." : err.message}`;
    }
  });

  generate($("#seed-hex").value);
}

if (typeof document !== "undefined") {
  main().catch((err) => {
    $("#verdict").className = "verdict fail";
    $("#verdict").innerHTML = `<strong>The theme tool couldn’t start</strong><span>${esc(err.message)}. Reload the page to try again.</span>`;
  });
}

// Exported so tests can compare the results with the app's own script.
export { contrast, readTheme, checkTheme, generateFile };
