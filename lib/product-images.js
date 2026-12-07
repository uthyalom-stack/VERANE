/**
 * Resolve VÉRANE-owned R2 image URLs through the Worker itself.
 * This avoids depending on the public r2.dev hostname in customer browsers.
 */
export function resolveProductImageUrl(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  if (raw.startsWith("/api/media/")) return raw;
  if (raw.startsWith("uploads/")) return `/api/media/${raw.split("/").map(encodeURIComponent).join("/")}`;
  if (raw.startsWith("/uploads/")) return `/api/media${raw.split("/").map(encodeURIComponent).join("/")}`;

  try {
    const url = new URL(raw);
    if (url.hostname.endsWith(".r2.dev") && url.pathname.startsWith("/uploads/")) {
      return `/api/media${url.pathname.split("/").map(encodeURIComponent).join("/")}`;
    }
  } catch {
    // Preserve non-URL values for existing external-image integrations.
  }
  return raw;
}

export function parseProductImages(value) {
  if (Array.isArray(value)) return value.map(resolveProductImageUrl).filter(Boolean);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(resolveProductImageUrl).filter(Boolean);
    if (typeof parsed === "string") return [resolveProductImageUrl(parsed)].filter(Boolean);
  } catch {
    return value.split(",").map((item) => resolveProductImageUrl(item)).filter(Boolean);
  }
  return [];
}
