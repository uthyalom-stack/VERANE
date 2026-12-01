"use client";

import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "verane-storefront-theme";

function applyTheme(mode) {
  const next = mode === "dark" ? "dark" : "light";
  const root = document.documentElement;
  const body = document.body;

  for (const element of [root, body]) {
    element.dataset.storeTheme = next;
    element.classList.toggle("verane-theme-dark", next === "dark");
    element.classList.toggle("verane-theme-light", next === "light");
  }
  root.style.colorScheme = next;
  body.style.colorScheme = next;
  window.dispatchEvent(new CustomEvent("verane-theme-change", { detail: { theme: next } }));
  return next;
}

export default function StorefrontThemeToggle() {
  const [theme, setTheme] = useState("light");
  const buttonRef = useRef(null);

  useEffect(() => {
    let initial = "light";
    try {
      initial = window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
    } catch {}
    setTheme(applyTheme(initial));

    const syncStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;
      const next = event.newValue === "dark" ? "dark" : "light";
      setTheme(applyTheme(next));
    };
    window.addEventListener("storage", syncStorage);
    return () => window.removeEventListener("storage", syncStorage);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    const applied = applyTheme(next);
    setTheme(applied);
    try {
      window.localStorage.setItem(STORAGE_KEY, applied);
    } catch {}
  };

  const dark = theme === "dark";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggleTheme}
      className="verane-theme-toggle"
      data-theme-toggle="true"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <span className="verane-theme-toggle-icon" aria-hidden="true">
        {dark ? "☼" : "☾"}
      </span>
      <span>{dark ? "Dark" : "Light"}</span>
    </button>
  );
}
