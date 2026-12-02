import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const DEFAULT_SECTIONS = [
  {
    key: "hero",
    sortOrder: 0,
    title: "TWO BRANDS. ONE EXPRESSION.",
    subtitle: "",
    description:
      "UTHY LUXURY and ALOMZIEE FOOTIES. Clothing, footwear and accessories made for people who refuse to look ordinary.",
    image: "",
    mobileImage: "",
    buttonText: "Explore Collection",
    buttonLink: "/catalog",
    secondaryButtonText: "Build Your Look",
    secondaryButtonLink: "/outfit-builder",
  },
  {
    key: "selected-pieces",
    sortOrder: 1,
    title: "Selected Pieces",
    subtitle: "Curated for you",
    description: "",
    image: "",
    mobileImage: "",
    buttonText: "View Collection",
    buttonLink: "/catalog",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "uthy",
    sortOrder: 2,
    title: "CLOTHED DIFFERENTLY.",
    subtitle: "UTHY LUXURY",
    description:
      "Custom shirts, tailored trousers, hoodies and traditional pieces crafted to give your wardrobe its own identity.",
    image: "",
    mobileImage: "",
    buttonText: "Explore UTHY",
    buttonLink: "/catalog?brand=UTHY_LUXURY",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "alomziee",
    sortOrder: 3,
    title: "FROM THE GROUND UP.",
    subtitle: "ALOMZIEE FOOTIES",
    description:
      "Handmade footwear and accessories built with character — shoes, sandals, slides, boots, belts and bags.",
    image: "",
    mobileImage: "",
    buttonText: "Explore Alomziee",
    buttonLink: "/catalog?brand=ALOMZIEE_FOOTIES",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "collaborations",
    sortOrder: 4,
    title: "UTHY × ALOMZIEE.",
    subtitle: "EXCLUSIVE EDITIONS",
    description:
      "Garments from UTHY LUXURY and footwear from ALOMZIEE FOOTIES crafted in unison. Co-created capsule collections designed to be worn together.",
    image: "",
    mobileImage: "",
    buttonText: "Explore Collaborations",
    buttonLink: "/collaborations",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "outfit-builder",
    sortOrder: 5,
    title: "BUILD YOUR LOOK.",
    subtitle: "Your wardrobe. Your rules.",
    description:
      "Mix UTHY clothing with ALOMZIEE footwear and accessories. Build the outfit in real time and see the complete look before you buy.",
    image: "",
    mobileImage: "",
    buttonText: "Enter Outfit Builder",
    buttonLink: "/outfit-builder",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "new-arrivals",
    sortOrder: 6,
    title: "New Arrivals",
    subtitle: "Just dropped",
    description: "",
    image: "",
    mobileImage: "",
    buttonText: "View Everything",
    buttonLink: "/catalog",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "story",
    sortOrder: 7,
    title: "CRAFTED WITH INTENTION.",
    subtitle: "The philosophy",
    description:
      "Two expressions. One philosophy. Pieces created with intention for people who don't want to look like everybody else.",
    image: "",
    mobileImage: "",
    buttonText: "Discover the Story",
    buttonLink: "/about",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
  {
    key: "newsletter",
    sortOrder: 8,
    title: "JOIN THE LIST.",
    subtitle: "Stay close",
    description:
      "New drops, exclusive pieces and early access.",
    image: "",
    mobileImage: "",
    buttonText: "Subscribe",
    buttonLink: "",
    secondaryButtonText: "",
    secondaryButtonLink: "",
  },
];

/**
 * Loads homepage sections in display order and adds any missing default sections.
 * @return {Promise<NextResponse>} A response containing the homepage sections or an error message.
 */
export async function GET() {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    if (!admin.isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden." },
        { status: 403 }
      );
    }

    // Reads must not mutate persistent state. Missing defaults are created
    // only when an authenticated Super Admin explicitly saves the editor.
    const [sections, layoutSetting] = await Promise.all([
      prisma.homepageSection.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.siteSetting.findUnique({ where: { key: "homepage-copy-layout" } }),
    ]);
    let savedLayout = {};
    try { savedLayout = JSON.parse(layoutSetting?.value || "{}"); } catch { savedLayout = {}; }
    const sourceSections = sections.length
      ? sections
      : DEFAULT_SECTIONS.map((section) => ({ ...section, enabled: true }));
    const hydratedSections = sourceSections.map((section) => ({
      ...section,
      copyLayout: savedLayout[section.key] || {},
    }));

    return NextResponse.json({
      success: true,
      sections: hydratedSections,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET HOMEPAGE ERROR:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load homepage sections" },
      { status: 500 }
    );
  }
}

/**
 * Saves homepage sections for Super Admin users.
 * @param {Request} request - The request containing a `sections` array in its JSON body.
 * @returns {Response} A response containing the saved sections, or an error status for unauthorized, forbidden, invalid, or failed requests.
 */
export async function PUT(request) {
  try {
    const admin = await getAdminSession();

    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    if (!admin.isSuperAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: "Forbidden. Site-level homepage sections are managed by Super Admin only.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();

    if (!Array.isArray(body.sections)) {
      return NextResponse.json(
        {
          error: "sections must be an array",
        },
        {
          status: 400,
        }
      );
    }

    const updatedSections = [];

    for (let index = 0; index < body.sections.length; index++) {
      const section = body.sections[index];

      if (!section.key) {
        continue;
      }

      const updated = await prisma.homepageSection.upsert({
        where: {
          key: section.key,
        },

        update: {
          enabled:
            section.enabled !== undefined
              ? Boolean(section.enabled)
              : true,

          sortOrder: index,

          title: section.title ?? "",
          subtitle: section.subtitle ?? "",
          description: section.description ?? "",

          image: section.image ?? "",
          mobileImage: section.mobileImage ?? section.image ?? "",
          contentPosition: ["left", "center", "right"].includes(section.contentPosition) ? section.contentPosition : "left",
          lightTextColor: /^#[0-9a-fA-F]{6}$/.test(section.lightTextColor || "") ? section.lightTextColor : "#ffffff",
          darkTextColor: /^#[0-9a-fA-F]{6}$/.test(section.darkTextColor || "") ? section.darkTextColor : "#ffffff",

          buttonText: section.buttonText ?? "",
          buttonLink: section.buttonLink ?? "",

          secondaryButtonText:
            section.secondaryButtonText ?? "",

          secondaryButtonLink:
            section.secondaryButtonLink ?? "",
        },

        create: {
          key: section.key,

          enabled:
            section.enabled !== undefined
              ? Boolean(section.enabled)
              : true,

          sortOrder: index,

          title: section.title ?? "",
          subtitle: section.subtitle ?? "",
          description: section.description ?? "",

          image: section.image ?? "",
          mobileImage: section.mobileImage ?? section.image ?? "",
          contentPosition: ["left", "center", "right"].includes(section.contentPosition) ? section.contentPosition : "left",
          lightTextColor: /^#[0-9a-fA-F]{6}$/.test(section.lightTextColor || "") ? section.lightTextColor : "#ffffff",
          darkTextColor: /^#[0-9a-fA-F]{6}$/.test(section.darkTextColor || "") ? section.darkTextColor : "#ffffff",

          buttonText: section.buttonText ?? "",
          buttonLink: section.buttonLink ?? "",

          secondaryButtonText:
            section.secondaryButtonText ?? "",

          secondaryButtonLink:
            section.secondaryButtonLink ?? "",
        },
      });

      updatedSections.push({ ...updated, copyLayout: section.copyLayout || {} });
    }

    // Keep per-element visual layout in one compact setting record. This avoids
    // a schema migration and prevents one database write per text element.
    const copyLayout = {};
    for (const section of body.sections) {
      if (!section?.key) continue;
      const source = section.copyLayout && typeof section.copyLayout === "object" ? section.copyLayout : {};
      const clean = {};
      for (const element of ["subtitle", "title", "description", "button", "secondaryButton"]) {
        const value = source[element];
        if (!value || typeof value !== "object") continue;
        const color = /^#[0-9a-fA-F]{6}$/.test(value.color || "") ? value.color : "#ffffff";
        const align = ["left", "center", "right"].includes(value.align) ? value.align : "left";
        const backgroundColor = value.backgroundColor === "transparent" ? "transparent" : (/^#[0-9a-fA-F]{6}$/.test(value.backgroundColor || "") ? value.backgroundColor : undefined);
        const fontWeight = ["300", "400", "500", "600", "700", "800"].includes(String(value.fontWeight)) ? String(value.fontWeight) : "400";
        clean[element] = {
          x: Number.isFinite(Number(value.x)) ? Math.max(0, Math.min(100, Number(value.x))) : 8,
          y: Number.isFinite(Number(value.y)) ? Math.max(0, Math.min(100, Number(value.y))) : 20,
          color,
          fontSize: Number.isFinite(Number(value.fontSize)) ? Math.max(8, Math.min(144, Number(value.fontSize))) : 16,
          align,
          fontWeight,
          ...(backgroundColor ? { backgroundColor } : {}),
          ...(Number.isFinite(Number(value.borderRadius)) ? { borderRadius: Math.max(0, Math.min(999, Number(value.borderRadius))) } : {}),
        };
      }
      if (source.image && typeof source.image === "object") {
        const cleanImage = {};
        for (const device of ["desktop", "mobile"]) {
          const value = source.image[device];
          if (!value || typeof value !== "object") continue;
          cleanImage[device] = {
            x: Number.isFinite(Number(value.x)) ? Math.max(0, Math.min(100, Number(value.x))) : 50,
            y: Number.isFinite(Number(value.y)) ? Math.max(0, Math.min(100, Number(value.y))) : 50,
            zoom: Number.isFinite(Number(value.zoom)) ? Math.max(1, Math.min(2.5, Number(value.zoom))) : 1,
            fit: value.fit === "contain" ? "contain" : "cover",
            brightness: Number.isFinite(Number(value.brightness)) ? Math.max(40, Math.min(160, Number(value.brightness))) : 100,
            contrast: Number.isFinite(Number(value.contrast)) ? Math.max(40, Math.min(160, Number(value.contrast))) : 100,
            saturation: Number.isFinite(Number(value.saturation)) ? Math.max(0, Math.min(180, Number(value.saturation))) : 100,
            opacity: Number.isFinite(Number(value.opacity)) ? Math.max(20, Math.min(100, Number(value.opacity))) : 100,
            blur: Number.isFinite(Number(value.blur)) ? Math.max(0, Math.min(12, Number(value.blur))) : 0,
            overlayOpacity: Number.isFinite(Number(value.overlayOpacity)) ? Math.max(0, Math.min(100, Number(value.overlayOpacity))) : 100,
          };
        }
        clean.image = cleanImage;
      }
      copyLayout[section.key] = clean;
    }
    await prisma.siteSetting.upsert({
      where: { key: "homepage-copy-layout" },
      update: { value: JSON.stringify(copyLayout) },
      create: { key: "homepage-copy-layout", value: JSON.stringify(copyLayout) },
    });

    return NextResponse.json({
      success: true,
      sections: updatedSections,
    });
  } catch (error) {
    console.error("SAVE HOMEPAGE ERROR:", error);

    return NextResponse.json(
      {
        error: "Failed to save homepage sections",
      },
      {
        status: 500,
      }
    );
  }
}