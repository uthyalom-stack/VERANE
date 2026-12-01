"use client";

export default function StorefrontThemeToggle() {
  return (
    <button
      type="button"
      suppressHydrationWarning
      className="verane-theme-toggle"
      data-theme-toggle="true"
      data-theme="light"
      aria-label="Switch to dark mode"
      aria-pressed="false"
      title="Switch to dark mode"
    >
      <span suppressHydrationWarning className="verane-theme-toggle-icon" data-theme-icon aria-hidden="true">☀</span>
    </button>
  );
}
