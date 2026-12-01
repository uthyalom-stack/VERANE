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
      <span suppressHydrationWarning className="verane-theme-toggle-icon" data-theme-icon aria-hidden="true">☾</span>
      <span suppressHydrationWarning className="verane-theme-toggle-label" data-theme-label>LIGHT MODE</span>
      <span className="verane-theme-toggle-track" aria-hidden="true">
        <span className="verane-theme-toggle-knob" data-theme-knob />
      </span>
    </button>
  );
}
