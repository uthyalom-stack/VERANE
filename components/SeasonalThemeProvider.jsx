"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function SeasonalThemeProvider() {
  const pathname = usePathname();
  const [active, setActive] = useState(null);
  const brand = pathname?.startsWith("/alomziee") ? "ALOMZIEE_FOOTIES" : "UTHY_LUXURY";

  useEffect(() => {
    let cancelled = false;
    let interval;
    const apply = (theme) => {
      const root = document.documentElement;
      const shell = document.querySelector(".storefront-shell");
      const accentTarget = shell || root;
      if (!theme) {
        root.removeAttribute("data-seasonal-theme");
        ["primary","secondary","background","surface","text","muted","accent"].forEach((key) => root.style.removeProperty(`--seasonal-${key}`));
        accentTarget.style.setProperty("--store-accent", "var(--primary-color, #b59a70)");
        accentTarget.style.removeProperty("--store-accent-soft");
        accentTarget.style.removeProperty("--store-bg");
        accentTarget.style.removeProperty("--store-panel");
        setActive(null);
        return;
      }
      root.setAttribute("data-seasonal-theme", theme.presetId || "custom");
      accentTarget.style.setProperty("--store-accent", `color-mix(in srgb, ${theme.colors?.primary || "#b59a70"} 55%, #b59a70)`);
      accentTarget.style.setProperty("--store-accent-soft", `${theme.colors?.primary || "#b59a70"}22`);
      accentTarget.style.setProperty("--store-bg", `color-mix(in srgb, ${theme.colors?.background || "#090908"} 30%, #090908)`);
      accentTarget.style.setProperty("--store-panel", `color-mix(in srgb, ${theme.colors?.surface || "#12110f"} 38%, #12110f)`);
      Object.entries(theme.colors || {}).forEach(([key, value]) => {
        if (["primary","secondary","background","surface","text","muted","accent"].includes(key) && /^#[0-9a-f]{6}$/i.test(value)) {
          root.style.setProperty(`--seasonal-${key}`, value);
        }
      });
      setActive(theme);
    };
    const load = async () => {
      try {
        const response = await fetch(`/api/seasonal-theme?brand=${brand}`, { cache: "no-store" });
        const data = await response.json();
        if (!cancelled) apply(response.ok && data.active ? data.theme : null);
      } catch {
        if (!cancelled) apply(null);
      }
    };
    load();
    interval = window.setInterval(load, 60000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.documentElement.removeAttribute("data-seasonal-theme");
      ["primary","secondary","background","surface","text","muted","accent"].forEach((key) => document.documentElement.style.removeProperty(`--seasonal-${key}`));
      const shell = document.querySelector(".storefront-shell");
      const accentTarget = shell || document.documentElement;
      accentTarget.style.removeProperty("--store-accent");
      accentTarget.style.removeProperty("--store-accent-soft");
      accentTarget.style.removeProperty("--store-bg");
      accentTarget.style.removeProperty("--store-panel");
    };
  }, [brand]);

  if (!active) return null;
  return (
    <>
      <div className="seasonal-announcement" role="status">
        <span>{active.headline}</span>
        {active.subheadline && <span className="seasonal-announcement-sub">{active.subheadline}</span>}
      </div>
      <style jsx global>{`
        :root[data-seasonal-theme] {
          --primary-color: var(--seasonal-primary);
        }
        :root[data-seasonal-theme] body {
          background-color: var(--seasonal-background) !important;
          color: var(--seasonal-text);
        }
        :root[data-seasonal-theme] .seasonal-announcement {
          position: relative;
          z-index: 60;
          display: flex;
          min-height: 36px;
          align-items: center;
          justify-content: center;
          gap: 12px;
          padding: 8px 16px;
          background: var(--seasonal-secondary);
          color: var(--seasonal-primary);
          text-align: center;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: .16em;
          text-transform: uppercase;
        }
        :root[data-seasonal-theme] .seasonal-announcement-sub {
          color: var(--seasonal-text);
          opacity: .75;
          font-weight: 400;
          letter-spacing: .04em;
          text-transform: none;
        }
        @media (max-width: 640px) {
          :root[data-seasonal-theme] .seasonal-announcement { flex-direction: column; gap: 3px; font-size: 8px; }
        }
        @media (prefers-reduced-motion: reduce) {
          :root[data-seasonal-theme] *, :root[data-seasonal-theme] *::before, :root[data-seasonal-theme] *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
        }
      `}</style>
    </>
  );
}
