(function () {
  "use strict";

  var STORAGE_KEY = "verane-storefront-theme";
  var root = document.documentElement;

  function readStoredTheme() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch (_) {
      return "light";
    }
  }

  function syncButton(theme) {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (button) {
      button.dataset.theme = theme;
      button.setAttribute("aria-pressed", String(theme === "dark"));
      button.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );
      button.setAttribute(
        "title",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );

      var label = button.querySelector("[data-theme-label]");
      var icon = button.querySelector("[data-theme-icon]");
      if (label) label.textContent = theme === "dark" ? "DARK MODE" : "LIGHT MODE";
      if (icon) icon.textContent = theme === "dark" ? "☼" : "☾";
    });
  }

  function applyTheme(value) {
    var theme = value === "dark" ? "dark" : "light";
    var body = document.body;

    [root, body].filter(Boolean).forEach(function (element) {
      element.dataset.storeTheme = theme;
      element.classList.toggle("verane-theme-dark", theme === "dark");
      element.classList.toggle("verane-theme-light", theme === "light");
      element.style.colorScheme = theme;
    });

    syncButton(theme);
    window.dispatchEvent(new CustomEvent("verane-theme-change", {
      detail: { theme: theme }
    }));
    return theme;
  }

  function handleToggle(event) {
    var target = event.target;
    if (target && target.nodeType === 3) target = target.parentElement;
    var button = target && typeof target.closest === "function"
      ? target.closest("[data-theme-toggle]")
      : null;

    if (!button) return;

    event.preventDefault();
    var current = root.dataset.storeTheme === "dark" ? "dark" : "light";
    var next = current === "dark" ? "light" : "dark";
    applyTheme(next);

    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch (_) {}
  }

  function handleStorage(event) {
    if (event.key === STORAGE_KEY) {
      applyTheme(event.newValue === "dark" ? "dark" : "light");
    }
  }

  // Apply the saved preference before the storefront paints, then use
  // delegated native events so the switch does not depend on React hydration.
  applyTheme(readStoredTheme());
  document.addEventListener("click", handleToggle, true);
  window.addEventListener("storage", handleStorage);
  window.addEventListener("pageshow", function () {
    applyTheme(readStoredTheme());
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      applyTheme(readStoredTheme());
    }, { once: true });
  }
})();
