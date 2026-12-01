"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "verane-storefront-theme";

function applyStorefrontTheme(nextTheme) {
  const theme = nextTheme === "dark" ? "dark" : "light";
  const root = document.documentElement;
  const body = document.body;
  root.dataset.storeTheme = theme;
  body.dataset.storeTheme = theme;
  root.style.colorScheme = theme;
  body.style.colorScheme = theme;
  return theme;
}

export default function StorefrontThemeToggle() {
  const [theme, setTheme] = useState("light");

  useEffect(() => {
    let saved = "light";
    try {
      saved = window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch {}
    setTheme(applyStorefrontTheme(saved));

    const syncTheme = (event) => {
      if (event.key !== STORAGE_KEY) return;
      const next = event.newValue === "dark" ? "dark" : "light";
      setTheme(applyStorefrontTheme(next));
    };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  function toggleTheme() {
    const next = applyStorefrontTheme(theme === "light" ? "dark" : "light");
    setTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
  }

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="verane-theme-toggle"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      aria-live="polite"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20.2 15.2A8.6 8.6 0 0 1 8.8 3.8 8.7 8.7 0 1 0 20.2 15.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16.5 3.2v3m-1.5-1.5h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
      <span>{isDark ? "Dark" : "Light"}</span>
    </button>
  );
}
