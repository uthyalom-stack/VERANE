import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const DEFAULT_SETTINGS = {
  siteName: "VÉRANE",
  tagline: "Two Brands. One Expression.",
  logo: "/verane-master-logo.svg",
  favicon: "/verane-favicon.svg",
  primaryColor: "#b59a70",
  email: "",
  phone: "",
  whatsapp: "",
  instagram: "",
  facebook: "",
  tiktok: "",
  announcementEnabled: "false",
  announcementText: "",
  uthyLogo: "/brand-logos/uthy-luxury-original.jpg",
  alomzieeLogo: "/brand-logos/alomziee-footies.svg",
  uthyName: "UTHY LUXURY",
  alomzieeName: "ALOMZIEE FOOTIES",
};

export async function GET() {
  try {
    const rows = await prisma.siteSetting.findMany();

    const settings = { ...DEFAULT_SETTINGS };

    const publicKeys = new Set(Object.keys(DEFAULT_SETTINGS));
    rows.forEach((row) => {
      if (publicKeys.has(row.key)) settings[row.key] = row.value;
    });

    return NextResponse.json(settings, {
      status: 200,
      headers: {
        "Cache-Control":
          "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("Failed to load site settings:", error);

    return NextResponse.json(
      { error: "Site settings are temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}