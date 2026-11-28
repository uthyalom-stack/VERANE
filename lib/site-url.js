/**
 * Normalize a configured public site URL.
 *
 * Cloudflare dashboard variables are often entered as hostnames without a
 * scheme. Next.js metadata and email links require an absolute URL.
 */
export function normalizeSiteUrl(value, fallback = "https://verane.vercel.app") {
  const candidate = String(value || "").trim() || fallback;
  const absolute = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;

  try {
    const url = new URL(absolute);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return fallback;
  }
}
