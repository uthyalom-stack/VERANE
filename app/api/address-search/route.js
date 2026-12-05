import { NextResponse } from "next/server";
import { recordFailedAttempt } from "@/lib/rate-limit";

/**
 * Normalizes a Geoapify feature into the unified VÉRANE address DTO.
 */
function normalizeGeoapifyFeature(feature, index) {
  const prop = feature?.properties || {};
  const coords = feature?.geometry?.coordinates || [];

  const lon = typeof prop.lon === "number" ? prop.lon : (typeof coords[0] === "number" ? coords[0] : null);
  const lat = typeof prop.lat === "number" ? prop.lat : (typeof coords[1] === "number" ? coords[1] : null);

  const houseNumber = prop.housenumber || "";
  const street = prop.street || prop.name || "";

  let addressLine1 = prop.address_line1 || "";
  if (!addressLine1) {
    if (houseNumber && street) {
      addressLine1 = `${houseNumber} ${street}`;
    } else if (street) {
      addressLine1 = street;
    }
  }

  const district = prop.suburb || prop.district || prop.quarter || prop.neighbourhood || "";
  const city = prop.city || prop.county || prop.municipality || "";
  const state = prop.state || "";
  const country = prop.country || "Nigeria";
  const countryCode = (prop.country_code || "ng").toLowerCase();
  const postcode = prop.postcode || "";

  let addressLine2 = prop.address_line2 || "";
  if (!addressLine2) {
    addressLine2 = [district, city, state, country].filter(Boolean).join(", ");
  }

  let formattedAddress = prop.formatted || "";
  if (!formattedAddress) {
    formattedAddress = [addressLine1, district, city, state, country].filter(Boolean).join(", ");
  }

  const id = `geoapify-${prop.place_id || index}`;

  return {
    id,
    provider: "geoapify",
    formattedAddress,
    addressLine1,
    addressLine2,
    houseNumber,
    street,
    district,
    city,
    state,
    postcode,
    country,
    countryCode,
    latitude: lat,
    longitude: lon,
  };
}

/** No-key Photon/OpenStreetMap fallback; only Nigerian matches are returned. */
async function queryPhoton(query) {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");
  url.searchParams.set("bbox", "2.6,4.2,14.7,13.9");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const data = await response.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const results = features.map((feature, index) => {
      const p = feature?.properties || {};
      const coords = feature?.geometry?.coordinates || [];
      const countryCode = String(p.countrycode || p.country_code || "").toLowerCase();
      const street = p.street || p.name || "";
      const houseNumber = p.housenumber || "";
      const addressLine1 = [houseNumber, street].filter(Boolean).join(" ").trim();
      const district = p.district || p.suburb || p.locality || "";
      const city = p.city || p.town || p.village || p.county || "";
      const state = p.state || "";
      const country = p.country || "Nigeria";
      const formattedAddress = [addressLine1, district, city, state, country].filter(Boolean).join(", ");
      return {
        id: "photon-" + (p.osm_type || "place") + "-" + (p.osm_id || index),
        provider: "photon", formattedAddress,
        addressLine1: addressLine1 || p.name || formattedAddress,
        addressLine2: [district, city, state, country].filter(Boolean).join(", "),
        houseNumber, street, district, city, state, postcode: p.postcode || "",
        country, countryCode,
        latitude: typeof coords[1] === "number" ? coords[1] : null,
        longitude: typeof coords[0] === "number" ? coords[0] : null,
      };
    }).filter((item) => item.countryCode === "ng" && item.formattedAddress.length > 5);
    return results.length ? results : null;
  } catch (error) {
    if (error?.name !== "AbortError") console.warn("Photon fallback failed:", error?.message || error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Query Geoapify Address Autocomplete API (primary provider).
 * Hard restricted to Nigeria using filter=countrycode:ng.
 */
async function queryGeoapify(query) {
  const apiKey = process.env.GEOAPIFY_API_KEY ? process.env.GEOAPIFY_API_KEY.trim() : "";
  if (!apiKey) return null;

  const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
  url.searchParams.set("text", query);
  url.searchParams.set("filter", "countrycode:ng");
  url.searchParams.set("apiKey", apiKey);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) {
      console.warn(`Geoapify autocomplete returned HTTP status ${response.status}`);
      return null;
    }

    const data = await response.json();
    const features = Array.isArray(data?.features) ? data.features : [];

    const results = features
      .map((feat, idx) => normalizeGeoapifyFeature(feat, idx))
      .filter((item) => item.formattedAddress && item.formattedAddress.length > 5);

    return results.length > 0 ? results : null;
  } catch (err) {
    if (err.name === "AbortError") {
      console.warn("Geoapify API request timed out (3500ms)");
    } else {
      console.error("Geoapify API error:", err);
    }
    return null;
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || searchParams.get("query") || "").trim();

    // Keep public provider requests bounded and require a meaningful query.
    if (!query || query.length < 3) {
      return NextResponse.json({ success: true, results: [] });
    }
    if (query.length > 120) {
      return NextResponse.json({ success: false, error: "Address search query is too long." }, { status: 400 });
    }

    const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = forwardedFor || request.headers.get("x-real-ip") || "unknown";
    const rateLimit = await recordFailedAttempt(`public:address-search:${clientIp}`, { windowMs: 60_000 });
    if (rateLimit.attempts > 20) {
      return NextResponse.json(
        { success: false, error: "Too many address searches. Please try again in a minute." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    // Primary: Geoapify. Fallback: Photon/OpenStreetMap when no usable results.
    let results = await queryGeoapify(query);
    if (!results || results.length === 0) results = await queryPhoton(query);

    return NextResponse.json({
      success: true,
      results: results || [],
    });
  } catch (error) {
    console.error("VÉRANE Address search API server exception:", error);

    return NextResponse.json({
      success: true,
      results: [],
    });
  }
}
