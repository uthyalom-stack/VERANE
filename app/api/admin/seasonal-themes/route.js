import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const VALID_BRANDS = ["UTHY_LUXURY", "ALOMZIEE_FOOTIES"];
const MAX_THEMES = 50;
const MAX_JSON_LENGTH = 200_000;

function storageKey(brand) {
  return \`seasonal-themes:\${brand}\`;
}

async function getStoreAdmin() {
  const admin = await getAdminSession();
  if (!admin || admin.isSuperAdmin || !VALID_BRANDS.includes(admin.brand)) return null;
  return admin;
}

function parseStored(value) {
  if (!value) return { themes: [] };
  try {
    const parsed = JSON.parse(value);
    return { themes: Array.isArray(parsed.themes) ? parsed.themes : [] };
  } catch {
    return { themes: [] };
  }
}

function validDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function hasScheduleConflict(themes, candidate) {
  const start = validDate(candidate.startAt);
  const end = validDate(candidate.endAt);
  if (!start || !end || end <= start) return true;
  return themes.some((theme) => {
    if (theme.id === candidate.id || theme.status === "disabled" || theme.status === "draft") return false;
    const otherStart = validDate(theme.startAt);
    const otherEnd = validDate(theme.endAt);
    if (!otherStart || !otherEnd) return false;
    return start < otherEnd && end > otherStart;
  });
}

export async function GET() {
  try {
    const admin = await getStoreAdmin();
    if (!admin) return NextResponse.json({ error: "Store admins only." }, { status: 403 });
    const setting = await prisma.siteSetting.findUnique({ where: { key: storageKey(admin.brand) } });
    const data = parseStored(setting?.value);
    return NextResponse.json({ success: true, brand: admin.brand, themes: data.themes }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("GET seasonal themes failed:", error);
    return NextResponse.json({ error: "Could not load seasonal themes." }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const admin = await getStoreAdmin();
    if (!admin) return NextResponse.json({ error: "Store admins only." }, { status: 403 });
    const body = await request.json();
    if (!body || typeof body !== "object" || !Array.isArray(body.themes)) {
      return NextResponse.json({ error: "A themes array is required." }, { status: 400 });
    }
    if (body.themes.length > MAX_THEMES || JSON.stringify(body).length > MAX_JSON_LENGTH) {
      return NextResponse.json({ error: "Theme library is too large." }, { status: 413 });
    }

    const existing = await prisma.siteSetting.findUnique({ where: { key: storageKey(admin.brand) } });
    const previous = parseStored(existing?.value).themes;
    const safeThemes = [];

    for (const item of body.themes) {
      if (!item || typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(item.id)) {
        return NextResponse.json({ error: "Every theme needs a valid ID." }, { status: 400 });
      }
      if (typeof item.name !== "string" || item.name.length > 100 || typeof item.presetId !== "string") {
        return NextResponse.json({ error: "Theme name or preset is invalid." }, { status: 400 });
      }
      const status = ["draft", "scheduled", "disabled"].includes(item.status) ? item.status : "draft";
      const startAt = typeof item.startAt === "string" ? item.startAt : "";
      const endAt = typeof item.endAt === "string" ? item.endAt : "";
      if (status === "scheduled") {
        if (!validDate(startAt) || !validDate(endAt) || new Date(endAt) <= new Date(startAt)) {
          return NextResponse.json({ error: "Scheduled themes need a valid start and end time." }, { status: 400 });
        }
        if (hasScheduleConflict(previous.filter((theme) => theme.status === "scheduled"), { ...item, startAt, endAt })) {
          return NextResponse.json({ error: "This schedule overlaps another theme. Adjust the dates before saving." }, { status: 409 });
        }
        if (hasScheduleConflict(safeThemes.filter((theme) => theme.status === "scheduled"), { ...item, startAt, endAt })) {
          return NextResponse.json({ error: "Two themes in this update overlap. Only one theme can be scheduled at a time." }, { status: 409 });
        }
      }
      const customColors = item.customColors && typeof item.customColors === "object" ? item.customColors : {};
      const sections = Array.isArray(item.sections) ? item.sections.slice(0, 20).map((section) => ({
        id: String(section?.id || "").slice(0, 80),
        enabled: section?.enabled !== false,
      })) : [];
      safeThemes.push({
        id: item.id,
        name: item.name.trim(),
        presetId: item.presetId.slice(0, 80),
        status,
        startAt,
        endAt,
        timezone: typeof item.timezone === "string" && item.timezone.length <= 80 ? item.timezone : "Africa/Lagos",
        headline: typeof item.headline === "string" ? item.headline.slice(0, 160) : "",
        subheadline: typeof item.subheadline === "string" ? item.subheadline.slice(0, 240) : "",
        customColors,
        sections,
        updatedAt: new Date().toISOString(),
      });
    }

    const value = JSON.stringify({ themes: safeThemes });
    await prisma.siteSetting.upsert({
      where: { key: storageKey(admin.brand) },
      update: { value },
      create: { key: storageKey(admin.brand), value },
    });
    return NextResponse.json({ success: true, themes: safeThemes });
  } catch (error) {
    console.error("PUT seasonal themes failed:", error);
    return NextResponse.json({ error: "Could not save seasonal themes." }, { status: 500 });
  }
}
