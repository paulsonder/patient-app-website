// Light/dark switch, screenshots that follow the theme, and the language menu.
// The theme follows the device until the visitor picks one; the choice is kept in localStorage,
// as is a language picked from the menu (the head of English pages reads it).
(() => {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const current = () => root.dataset.theme || (media.matches ? "dark" : "light");

  function apply() {
    const chosen = root.dataset.theme;
    // <source data-theme-source="dark"> shows the dark screenshot; when the visitor has chosen a
    // theme, it applies to that choice instead of the device setting.
    for (const s of document.querySelectorAll("source[data-theme-source]")) {
      s.media = chosen ? (chosen === "dark" ? "all" : "not all") : "(prefers-color-scheme: dark)";
    }
    const button = document.querySelector(".theme-toggle");
    if (button) {
      const label = current() === "dark" ? button.dataset.toLight : button.dataset.toDark;
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".theme-toggle")) {
      root.dataset.theme = current() === "dark" ? "light" : "dark";
      try { localStorage.setItem("theme", root.dataset.theme); } catch {}
      apply();
    }
    // Remember a language picked from the menu, so English pages stop redirecting to the browser's language.
    const pick = e.target.closest("a[data-lang]");
    if (pick) { try { localStorage.setItem("lang", pick.dataset.lang); } catch {} }
    // Close the language menu when clicking anywhere else.
    const menu = document.querySelector(".lang-menu[open]");
    if (menu && !menu.contains(e.target)) menu.open = false;
  });
  document.addEventListener("keydown", (e) => {
    const menu = document.querySelector(".lang-menu[open]");
    if (e.key === "Escape" && menu) { menu.open = false; menu.querySelector("summary").focus(); }
  });
  media.addEventListener("change", apply);
  apply();
})();
