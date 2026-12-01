import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getSeasonalPreset } from "@/lib/seasonal-themes";

const VALID_BRANDS = ["UTHY_LUXURY", "ALOMZIEE_FOOTIES"];

export async function GET(request) {
  const brand = new URL(request.url).searchParams.get("brand") || "UTHY_LUXURY";
  if (!VALID_BRANDS.includes(brand)) {
    return NextResponse.json({ error: "Invalid storefront." }, { status: 400 });
  }
  try {
    const setting = await prisma.siteSetting.findUnique({ where: { key: \`seasonal-themes:\${brand}\` } });
    let themes = [];
    try {
      const parsed = JSON.parse(setting?.value || "{}");
      themes = Array.isArray(parsed.themes) ? parsed.themes : [];
    } catch {
      themes = [];
    }
    const now = Date.now();
    const active = themes.find((theme) =>
      theme.status === "scheduled" &&
      Number.isFinite(Date.parse(theme.startAt)) &&
      Number.isFinite(Date.parse(theme.endAt)) &&
      Date.parse(theme.startAt) <= now &&
      Date.parse(theme.endAt) > now
    );
    if (!active) {
      return NextResponse.json({ active: false }, { headers: { "Cache-Control": "no-store" } });
    }
    const preset = getSeasonalPreset(active.presetId);
    if (!preset) return NextResponse.json({ active: false }, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({
      active: true,
      theme: {
        id: active.id,
        name: active.name,
        presetId: active.presetId,
        colors: { ...preset.colors, ...(active.customColors || {}) },
        decoration: preset.decoration,
        headline: active.headline || preset.headline,
        subheadline: active.subheadline || preset.subheadline,
        sections: active.sections?.length ? active.sections : preset.sections.map((id) => ({ id, enabled: true })),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Public seasonal theme lookup failed:", error);
    return NextResponse.json({ active: false }, { headers: { "Cache-Control": "no-store" } });
  }
}
