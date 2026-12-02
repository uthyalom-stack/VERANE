import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const DEFAULT_SETTINGS = {
  siteName: "VÉRANE",
  tagline: "Two Brands. One Expression.",
  logo: "",
  favicon: "",
  primaryColor: "#f5b942",
  backgroundColor: "#070707",
  email: "",
  phone: "",
  whatsapp: "",
  instagram: "",
  facebook: "",
  tiktok: "",
  announcementEnabled: "false",
  announcementText: "",

  // SHIPBUBBLE PHYSICAL DELIVERY ORIGIN & CATEGORY
  shipbubbleOriginName: "",
  shipbubbleOriginEmail: "",
  shipbubbleOriginPhone: "",
  shipbubbleOriginCountry: "Nigeria",
  shipbubbleOriginState: "",
  shipbubbleOriginCity: "",
  shipbubbleOriginStreet: "",
  shipbubbleCategoryId: "",

  // VÉRANE RECEIPT BRANDING
  veraneLogo: "",
  veraneName: "VÉRANE",
  veraneAddress: "",
  veranePhone: "",
  veraneEmail: "",
  veraneWebsite: "https://verane.com",

  // UTHY LUXURY RECEIPT BRANDING
  uthyLogo: "",
  uthyName: "UTHY LUXURY",
  uthyAddress: "",
  uthyPhone: "",
  uthyEmail: "",
  uthyWebsite: "",

  // ALOMZIEE FOOTIES RECEIPT BRANDING
  alomzieeLogo: "",
  alomzieeName: "ALOMZIEE FOOTIES",
  alomzieeAddress: "",
  alomzieePhone: "",
  alomzieeEmail: "",
  alomzieeWebsite: "",
};

/**
 * Loads platform settings for an authenticated super administrator.
 * @returns {Promise<NextResponse>} A response containing the merged platform settings, or an authorization error.
 */
export async function GET() {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!admin.isSuperAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Platform settings are restricted to Super Admin." },
        { status: 403 }
      );
    }

    const rows = await prisma.siteSetting.findMany();

    const settings = {
      ...DEFAULT_SETTINGS,
    };

    rows.forEach((row) => {
      settings[row.key] = row.value;
    });

    return NextResponse.json(settings);
  } catch (error) {
    console.error("Failed loading settings:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load settings." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * Saves platform settings provided by an authenticated super administrator.
 * @param {Request} request - The request containing settings to save.
 * @return {Promise<NextResponse>} A response indicating success, authorization failure, or a server error.
 */
export async function PUT(request) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!admin.isSuperAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Platform settings are restricted to Super Admin." },
        { status: 403 }
      );
    }

    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid settings payload." }, { status: 400 });
    }
    const entries = Object.entries(body).filter(([key, value]) =>
      /^[a-zA-Z0-9:_-]{1,120}$/.test(key) && value !== undefined
    );
    if (!entries.length) {
      return NextResponse.json({ error: "No valid settings were provided." }, { status: 400 });
    }
    await prisma.$transaction(entries.map(([key, value]) => prisma.siteSetting.upsert({
      where: { key },
      update: { value: typeof value === "string" ? value : JSON.stringify(value) },
      create: { key, value: typeof value === "string" ? value : JSON.stringify(value) },
    })));

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error("Failed saving settings:", error);

    return NextResponse.json(
      {
        success: false,
        error: error?.message ? `Unable to save settings: ${error.message}` : "Unable to save settings",
      },
      {
        status: 500,
      }
    );
  }
}
