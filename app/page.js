import Link from "next/link";
import prisma from "@/lib/prisma";
import SiteFooter from "@/components/SiteFooter";
import StorefrontProductCard from "@/components/storefront/ProductCard";
import { getSeasonalPreset } from "@/lib/seasonal-themes";

export const dynamic = "force-dynamic";

const FALLBACK_SECTIONS = [
  {
    key: "hero",
    enabled: true,
    title: "TWO BRANDS. ONE EXPRESSION.",
    subtitle: "VÉRANE ATELIER",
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
    enabled: true,
    title: "Selected Pieces",
    subtitle: "Curated for you",
    description: "",
    image: "",
    mobileImage: "",
    buttonText: "View Collection",
    buttonLink: "/catalog",
  },
  {
    key: "uthy",
    enabled: true,
    title: "CLOTHED DIFFERENTLY.",
    subtitle: "UTHY LUXURY",
    description:
      "Custom shirts, tailored trousers, hoodies and traditional pieces crafted to give your wardrobe its own identity.",
    image: "",
    mobileImage: "",
    buttonText: "Explore UTHY",
    buttonLink: "/uthy",
  },
  {
    key: "alomziee",
    enabled: true,
    title: "FROM THE GROUND UP.",
    subtitle: "ALOMZIEE FOOTIES",
    description:
      "Handmade footwear and accessories built with character - shoes, sandals, slides, boots, belts and bags.",
    image: "",
    mobileImage: "",
    buttonText: "Explore Alomziee",
    buttonLink: "/alomziee",
  },
  {
    key: "collaborations",
    enabled: true,
    title: "UTHY × ALOMZIEE.",
    subtitle: "EXCLUSIVE EDITIONS",
    description:
      "Garments from UTHY LUXURY and footwear from ALOMZIEE FOOTIES crafted in unison. Co-created capsule collections designed to be worn together.",
    image: "",
    mobileImage: "",
    buttonText: "Explore Collaborations",
    buttonLink: "/collaborations",
  },
  {
    key: "outfit-builder",
    enabled: true,
    title: "BUILD YOUR LOOK.",
    subtitle: "Your wardrobe. Your rules.",
    description:
      "Mix UTHY clothing with ALOMZIEE footwear and accessories. Build the outfit in real time and see the complete look before you buy.",
    image: "",
    mobileImage: "",
    buttonText: "Enter Outfit Builder",
    buttonLink: "/outfit-builder",
  },
  {
    key: "new-arrivals",
    enabled: true,
    title: "New Arrivals",
    subtitle: "Just dropped",
    description: "",
    image: "",
    mobileImage: "",
    buttonText: "View Everything",
    buttonLink: "/catalog",
  },
  {
    key: "story",
    enabled: true,
    title: "CRAFTED WITH INTENTION.",
    subtitle: "The philosophy",
    description:
      "Two expressions. One philosophy. Pieces created with intention for people who do not want to look like everybody else.",
    image: "",
    mobileImage: "",
    buttonText: "Discover the Story",
    buttonLink: "/about",
  },
  {
    key: "newsletter",
    enabled: true,
    title: "JOIN THE LIST.",
    subtitle: "Stay close",
    description:
      "New drops, exclusive pieces and early access.",
    image: "",
    mobileImage: "",
    buttonText: "Subscribe",
    buttonLink: "",
  },
];

function homepageCopyStyle(section) {
  return {
    "--homepage-light-text": section?.lightTextColor || "#ffffff",
    "--homepage-dark-text": section?.darkTextColor || "#ffffff",
  };
}

const HOMEPAGE_LAYER_DEFAULTS = {
  subtitle: { x: 8, y: 18, color: "#d0bd9d", fontSize: 12, align: "left" },
  title: { x: 8, y: 34, color: "#ffffff", fontSize: 72, align: "left" },
  description: { x: 8, y: 57, color: "#dedbd5", fontSize: 14, align: "left" },
  button: { x: 8, y: 78, color: "#111111", fontSize: 11, align: "left" },
  secondaryButton: { x: 42, y: 78, color: "#ffffff", fontSize: 11, align: "left" },
};

const HOMEPAGE_POSITIONED_SECTIONS = new Set(["hero", "uthy", "alomziee", "collaborations", "story"]);

function homepageElementStyle(section, element) {
  // Keep all customer-facing copy in normal document flow. Only apply explicit
  // saved colour/type choices; never apply editor canvas coordinates or banner defaults.
  const saved = section?.copyLayout?.[element];
  if (!saved || typeof saved !== "object") return undefined;
  const style = {};
  if (/^#[0-9a-fA-F]{6}$/.test(saved.color || "")) style.color = saved.color;
  if (Number.isFinite(Number(saved.fontSize))) {
    style.fontSize = `${Math.max(8, Math.min(96, Number(saved.fontSize)))}px`;
  }
  return Object.keys(style).length ? style : undefined;
}

/* =========================================================
   HOMEPAGE DATA
========================================================= */

async function getHomepageSections() {
  try {
    const [dbSections, layoutSetting] = await Promise.all([
      prisma.homepageSection.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.siteSetting.findUnique({ where: { key: "homepage-copy-layout" } }),
    ]);
    let savedLayout = {};
    try { savedLayout = JSON.parse(layoutSetting?.value || "{}"); } catch { savedLayout = {}; }

    const dbMap = new Map(dbSections.map((s) => [s.key, s]));

    const mergedSections = FALLBACK_SECTIONS.map((fallback, fallbackIndex) => {
      const dbSec = dbMap.get(fallback.key);
      return {
        ...fallback,
        ...(dbSec || {}),
        copyLayout: savedLayout[fallback.key] || {},
        sortOrder: Number.isFinite(dbSec?.sortOrder) ? dbSec.sortOrder : fallbackIndex,
      };
    });

    dbSections.forEach((dbSec) => {
      if (!FALLBACK_SECTIONS.some((fallback) => fallback.key === dbSec.key)) {
        mergedSections.push({ ...dbSec, copyLayout: savedLayout[dbSec.key] || {} });
      }
    });

    return mergedSections.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  } catch (error) {
    console.error("Homepage sections error:", error);
    return FALLBACK_SECTIONS;
  }
}

async function getActiveSeasonalTheme(brand = "UTHY_LUXURY") {
  try {
    const setting = await prisma.siteSetting.findUnique({
      where: { key: `seasonal-themes:${brand}` },
    });
    const saved = JSON.parse(setting?.value || "{}");
    const now = Date.now();
    const active = (Array.isArray(saved.themes) ? saved.themes : []).find((theme) =>
      theme.status === "scheduled" &&
      Date.parse(theme.startAt) <= now &&
      Date.parse(theme.endAt) > now
    );
    if (!active) return null;
    const preset = getSeasonalPreset(active.presetId);
    if (!preset) return null;
    return {
      ...preset,
      ...active,
      colors: { ...preset.colors, ...(active.customColors || {}) },
      sections: active.sections?.length ? active.sections : preset.sections.map((id) => ({ id, enabled: true })),
    };
  } catch (error) {
    console.error("Seasonal homepage theme unavailable:", error);
    return null;
  }
}

async function getProducts() {
  try {
    const products = await prisma.product.findMany({
      where: {
        archivedAt: null,
      },
      orderBy: {
        createdAt: "desc",
      },
      // The homepage cards only need storefront display and quick-add data.
      // Avoid hydrating every product field and unrelated database columns.
      select: {
        id: true,
        name: true,
        brand: true,
        category: true,
        price: true,
        description: true,
        images: true,
        inventory: true,
        initialInventory: true,
        customSizingEnabled: true,
        fulfillmentTime: true,
        preOrderEnabled: true,
        sizeType: true,
        optionGroups: true,
        variants: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            stock: true,
            initialStock: true,
            size: true,
            colorId: true,
            color: { select: { id: true, name: true, hex: true } },
          },
        },
        productColors: {
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, hex: true },
        },
      },
    });

    return products;
  } catch (error) {
    console.error("Homepage products error:", error);
    return [];
  }
}

/* =========================================================
   HELPERS
========================================================= */

function hasSectionImage(section) {
  return Boolean(section?.image?.trim() || section?.mobileImage?.trim());
}

function SectionImage({ section, className = "" }) {
  const image = section?.image?.trim() || section?.mobileImage?.trim();
  if (!image) return null;
  const mobileImage = section?.mobileImage?.trim();
  const desktop = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, ...(section?.copyLayout?.image?.desktop || {}) };
  const mobile = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, ...(section?.copyLayout?.image?.mobile || {}) };
  const key = String(section?.key || "section").replace(/[^a-z0-9_-]/gi, "");
  const responsiveCss = `@media(max-width:767px){html:not([data-verane-editor-preview="true"]) .homepage-section-image-${key}{object-position:${mobile.x}% ${mobile.y}%!important;object-fit:${mobile.fit}!important;transform:scale(${mobile.zoom})!important;filter:brightness(${mobile.brightness}%) contrast(${mobile.contrast}%) saturate(${mobile.saturation}%) blur(${mobile.blur}px)!important;opacity:${mobile.opacity / 100}!important}html:not([data-verane-editor-preview="true"]) .homepage-overlay-${key}{opacity:${(mobile.overlayOpacity ?? 100) / 100}!important}}`;
  return <><style>{responsiveCss}</style><picture className="absolute inset-0 block h-full w-full"><source media="(max-width: 767px)" srcSet={mobileImage || image} /><img src={image} alt={section?.title || "VÉRANE"} data-homepage-image="" data-homepage-section-image={key} loading={section?.key === "hero" ? "eager" : "lazy"} fetchPriority={section?.key === "hero" ? "high" : "auto"} decoding="async" className={`${className} homepage-section-image-${key}`} style={{ objectPosition: `${desktop.x}% ${desktop.y}%`, objectFit: desktop.fit, transform: `scale(${desktop.zoom})`, filter: `brightness(${desktop.brightness}%) contrast(${desktop.contrast}%) saturate(${desktop.saturation}%) blur(${desktop.blur}px)`, opacity: desktop.opacity / 100 }} /></picture></>;
}

/* =========================================================
   HORIZONTAL PRODUCT RAIL
========================================================= */

function ProductRail({
  products,
  variantMode = "standard",
  emptyText = "No products available yet.",
}) {
  if (!products.length) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 bg-neutral-950/40 px-6 py-16 text-center">
        <p className="text-sm font-light text-neutral-500">
          {emptyText}
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        className="
          flex
          gap-4
          md:gap-6
          overflow-x-auto
          snap-x
          snap-mandatory
          pb-6
          pr-5
          scrollbar-hide
          overscroll-x-contain
        "
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="shrink-0 snap-start w-[72vw] sm:w-[42vw] md:w-[30vw] lg:w-[23vw]"
          >
            <StorefrontProductCard
              product={product}
              variant={variantMode}
            />
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3 text-[9px] uppercase tracking-luxury text-neutral-500">
        <span className="h-px w-8 bg-amber-400/40" />
        <span>Swipe to explore atelier pieces</span>
        <span className="text-amber-400">→</span>
      </div>
    </div>
  );
}

export default async function HomePage() {
  const [sections, products, seasonalTheme] = await Promise.all([
    getHomepageSections(),
    getProducts(),
    getActiveSeasonalTheme("UTHY_LUXURY"),
  ]);

  const getSection = (key) => {
    const found = sections.find((section) => section.key === key);
    if (found) return found;
    return FALLBACK_SECTIONS.find((s) => s.key === key) || null;
  };

  // Customer storefront uses a deliberate editorial sequence. Admin sort-order
  // values do not reshuffle the homepage into an incoherent mix of banners and rails.
  // Keep the storefront's editorial sequence stable regardless of admin record order.
  const storefrontSectionOrder = [
    "hero",
    "selected-pieces",
    "uthy",
    "alomziee",
    "new-arrivals",
    "collaborations",
    "outfit-builder",
    "story",
    "newsletter",
  ];
  const orderOf = (key) => {
    const index = storefrontSectionOrder.indexOf(key);
    return index < 0 ? 999 : index;
  };

  const baseHero = getSection("hero");
  const hero = seasonalTheme
    ? { ...baseHero, title: seasonalTheme.headline, subtitle: seasonalTheme.name, description: seasonalTheme.subheadline, buttonText: "Shop the seasonal edit", buttonLink: "/catalog" }
    : baseHero;
  const selected = getSection("selected-pieces");
  const uthy = getSection("uthy");
  const alomziee = getSection("alomziee");
  const collaborationsSection = getSection("collaborations");
  const outfit = getSection("outfit-builder");
  const arrivals = getSection("new-arrivals");
  const story = getSection("story");
  const newsletter = getSection("newsletter");

  const selectedProducts = products.slice(0, 8);

  const uthyProducts = products.filter(
    (product) => product.brand === "UTHY_LUXURY"
  );

  const alomzieeProducts = products.filter(
    (product) => product.brand === "ALOMZIEE_FOOTIES"
  );

  const newArrivals = products.slice(0, 8);

  return (
    <main className="storefront-home flex flex-col bg-[#070707] text-[#f5f5f5] overflow-hidden">

      {/* =====================================================
          HERO
      ===================================================== */}

<div data-homepage-order="hero" style={{ order: orderOf("hero") }}>
            {hero?.enabled !== false && (
        <section data-homepage-section="hero" className="relative min-h-screen flex items-center overflow-hidden border-b border-white/[0.08]">
          <div className="absolute inset-0">
            <SectionImage
              section={hero}
              className="absolute inset-0 w-full h-full object-cover"
            />

            <div data-homepage-overlay className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/50 to-[#070707] homepage-overlay-hero" style={{ opacity: (hero?.copyLayout?.image?.desktop?.overlayOpacity ?? 100) / 100 }} />
            <div data-homepage-overlay className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/30 to-transparent homepage-overlay-hero" style={{ opacity: (hero?.copyLayout?.image?.desktop?.overlayOpacity ?? 100) / 100 }} />
          </div>

          <div className="static z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 w-full py-36">
            <div className="verane-homepage-copy relative max-w-4xl" data-position={hero?.contentPosition || "left"} style={homepageCopyStyle(hero)}>

              <div className="flex items-center gap-3 mb-6">
                <span className="h-px w-8 bg-amber-400" />
                <p className="text-[10px] font-bold tracking-couture uppercase text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(hero, "subtitle")}>
                  {hero?.subtitle || "VÉRANE ATELIER"}
                </p>
              </div>

              <img
                src="/verane-master-logo.svg"
                alt="VÉRANE"
                width="620"
                height="150"
                loading="eager"
                decoding="async"
                className="mb-7 block h-auto w-[min(72vw,310px)] max-h-[76px] object-contain object-left"
              />

              <h1 className="homepage-copy-title text-5xl sm:text-7xl md:text-8xl lg:text-[8.5rem] font-editorial font-light leading-[0.85] tracking-tight text-white" data-homepage-layer="title" style={homepageElementStyle(hero, "title")}>
                {hero?.title || "TWO BRANDS. ONE EXPRESSION."}
              </h1>

              {hero?.description && (
                <p className="homepage-copy-description mt-8 max-w-xl text-neutral-300 font-light text-base md:text-lg leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(hero, "description")}>
                  {hero.description}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-4 mt-12">
                {hero?.buttonText && (
                  <Link
                    href={hero.buttonLink || "/catalog"}
                    className="px-9 py-4 rounded-full bg-amber-400 text-black font-bold text-xs uppercase tracking-luxury text-center hover:bg-amber-300 transition shadow-xl shadow-amber-400/10" data-homepage-layer="button" style={homepageElementStyle(hero, "button")}
                  >
                    {hero.buttonText} →
                  </Link>
                )}

                {hero?.secondaryButtonText && (
                  <Link
                    href={hero.secondaryButtonLink || "/outfit-builder"}
                    className="border border-white/20 backdrop-blur-md px-9 py-4 rounded-full font-bold text-xs uppercase tracking-luxury text-center text-white hover:bg-white hover:text-black transition" data-homepage-layer="secondaryButton" style={homepageElementStyle(hero, "secondaryButton")}
                  >
                    {hero.secondaryButtonText}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

</div>
            {/* =====================================================
          SELECTED PIECES
      ===================================================== */}

<div data-homepage-order="selected-pieces" style={{ order: orderOf("selected-pieces") }}>
            {selected?.enabled !== false && (
        <section data-homepage-section="selected-pieces" className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-5 border-b border-white/[0.06] pb-6">
            <div>
              {selected?.subtitle && (
                <div className="flex items-center gap-3 mb-2">
                  <span className="h-px w-6 bg-amber-400" />
                  <p className="text-[9px] font-bold tracking-couture uppercase text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(selected, "subtitle")}>
                    {selected?.subtitle}
                  </p>
                </div>
              )}

              <h2 className="text-3xl sm:text-5xl font-editorial font-light tracking-tight text-white" data-homepage-layer="title" style={homepageElementStyle(selected, "title")}>
                {selected?.title}
              </h2>
            </div>

            {selected?.buttonText && (
              <Link
                href={selected?.buttonLink || "/catalog"}
                className="text-xs font-bold uppercase tracking-luxury text-amber-400/90 hover:text-amber-300 transition" data-homepage-layer="button" style={homepageElementStyle(selected, "button")}
              >
                {selected?.buttonText} →
              </Link>
            )}
          </div>

          <ProductRail
            products={selectedProducts}
            variantMode="standard"
            emptyText="Products will appear here once added from the admin."
          />
        </section>
      )}

</div>
            {/* =====================================================
          UTHY LUXURY
      ===================================================== */}

<div data-homepage-order="uthy" style={{ order: orderOf("uthy") }}>
            {uthy?.enabled !== false && (
        <>
          <section data-homepage-section="uthy" className="relative min-h-[75vh] flex items-center overflow-hidden border-y border-white/[0.08]">
            <SectionImage
              section={uthy}
              className="absolute inset-0 w-full h-full object-cover"
            />

            {!hasSectionImage(uthy) && (
              <div className="absolute inset-0 bg-neutral-950" />
            )}

            <div data-homepage-overlay className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-transparent homepage-overlay-uthy" style={{ opacity: (uthy?.copyLayout?.image?.desktop?.overlayOpacity ?? 100) / 100 }} />

            <div className="static z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 w-full py-20">
              <div className="verane-homepage-copy relative max-w-xl" data-position={uthy?.contentPosition || "left"} style={homepageCopyStyle(uthy)}>

                {uthy.subtitle && (
                  <p className="text-[10px] font-bold tracking-couture uppercase mb-4 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(uthy, "subtitle")}>
                    {uthy.subtitle}
                  </p>
                )}

                <h2 className="homepage-copy-title text-4xl sm:text-6xl lg:text-7xl font-editorial font-light leading-[0.9] text-white" data-homepage-layer="title" style={homepageElementStyle(uthy, "title")}>
                  {uthy.title}
                </h2>

                {uthy.description && (
                  <p className="homepage-copy-description text-neutral-300 font-light mt-6 leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(uthy, "description")}>
                    {uthy.description}
                  </p>
                )}

                {uthy.buttonText && (
                  <Link
                    href={uthy.buttonLink || "/catalog?brand=UTHY_LUXURY"}
                    className="inline-block mt-8 bg-white text-black px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury hover:bg-amber-400 transition shadow-lg" data-homepage-layer="button" style={homepageElementStyle(uthy, "button")}
                  >
                    {uthy.buttonText} →
                  </Link>
                )}
              </div>
            </div>
          </section>

          <section className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-20">
            <div className="flex justify-between items-center mb-8 border-b border-white/[0.06] pb-4">
              <div>
                <p className="text-[9px] font-bold tracking-couture uppercase text-amber-400 mb-1">
                  UTHY LUXURY SELECTION
                </p>

                <h3 className="text-2xl sm:text-3xl font-editorial font-light text-white">
                  Curated Garments
                </h3>
              </div>

              <Link
                href="/catalog?brand=UTHY_LUXURY"
                className="text-xs font-bold uppercase tracking-luxury text-neutral-400 hover:text-white transition"
              >
                Shop UTHY →
              </Link>
            </div>

            <ProductRail
              products={uthyProducts}
              variantMode="uthy"
              emptyText="UTHY products will appear here once added."
            />
          </section>
        </>
      )}

</div>
            {/* =====================================================
          ALOMZIEE FOOTIES
      ===================================================== */}

<div data-homepage-order="alomziee" style={{ order: orderOf("alomziee") }}>
            {alomziee?.enabled !== false && (
        <>
          <section data-homepage-section="alomziee" className="relative min-h-[75vh] flex items-center overflow-hidden border-y border-white/[0.08]">
            <SectionImage
              section={alomziee}
              className="absolute inset-0 w-full h-full object-cover"
            />

            {!hasSectionImage(alomziee) && (
              <div className="absolute inset-0 bg-neutral-950" />
            )}

            <div data-homepage-overlay className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-transparent homepage-overlay-alomziee" style={{ opacity: (alomziee?.copyLayout?.image?.desktop?.overlayOpacity ?? 100) / 100 }} />

            <div className="static z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 w-full py-20">
              <div className="verane-homepage-copy max-w-xl" data-position={alomziee?.contentPosition || "left"} style={homepageCopyStyle(alomziee)}>

                {alomziee.subtitle && (
                  <p className="text-[10px] font-bold tracking-couture uppercase mb-4 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(alomziee, "subtitle")}>
                    {alomziee.subtitle}
                  </p>
                )}

                <h2 className="text-4xl sm:text-6xl lg:text-7xl font-editorial font-light leading-[0.9] text-white" data-homepage-layer="title" style={homepageElementStyle(alomziee, "title")}>
                  {alomziee.title}
                </h2>

                {alomziee.description && (
                  <p className="homepage-copy-description text-neutral-300 font-light mt-6 leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(alomziee, "description")}>
                    {alomziee.description}
                  </p>
                )}

                {alomziee.buttonText && (
                  <Link
                    href={
                      alomziee.buttonLink ||
                      "/catalog?brand=ALOMZIEE_FOOTIES"
                    }
                    className="inline-block mt-8 bg-white text-black px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury hover:bg-amber-400 transition shadow-lg" data-homepage-layer="button" style={homepageElementStyle(alomziee, "button")}
                  >
                    {alomziee.buttonText} →
                  </Link>
                )}
              </div>
            </div>
          </section>

          <section className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-20">
            <div className="flex justify-between items-center mb-8 border-b border-white/[0.06] pb-4">
              <div>
                <p className="text-[9px] font-bold tracking-couture uppercase text-amber-400 mb-1">
                  ALOMZIEE FOOTIES SELECTION
                </p>

                <h3 className="text-2xl sm:text-3xl font-editorial font-light text-white">
                  Handcrafted Footwear
                </h3>
              </div>

              <Link
                href="/catalog?brand=ALOMZIEE_FOOTIES"
                className="text-xs font-bold uppercase tracking-luxury text-neutral-400 hover:text-white transition"
              >
                Shop Alomziee →
              </Link>
            </div>

            <ProductRail
              products={alomzieeProducts}
              variantMode="alomziee"
              emptyText="ALOMZIEE products will appear here once added."
            />
          </section>
        </>
      )}

</div>
            {/* =====================================================
          COLLABORATIONS
      ===================================================== */}

<div data-homepage-order="collaborations" style={{ order: orderOf("collaborations") }}>
            {collaborationsSection?.enabled !== false && (
        <section data-homepage-section="collaborations" className="relative min-h-[65vh] flex items-center overflow-hidden border-y border-white/[0.08] my-12">
          <SectionImage
            section={collaborationsSection}
            className="absolute inset-0 w-full h-full object-cover"
          />

          {!hasSectionImage(collaborationsSection) && (
            <div className="absolute inset-0 bg-neutral-950" />
          )}

          <div data-homepage-overlay className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-transparent" />

          <div className="static z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 w-full py-20">
            <div className="verane-homepage-copy max-w-xl" data-position={collaborationsSection?.contentPosition || "left"} style={homepageCopyStyle(collaborationsSection)}>
              {collaborationsSection.subtitle && (
                <p className="text-[10px] font-bold tracking-couture uppercase mb-4 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(collaborationsSection, "subtitle")}>
                  {collaborationsSection.subtitle}
                </p>
              )}

              <h2 className="homepage-copy-title text-4xl sm:text-6xl font-editorial font-light leading-[0.9] text-white" data-homepage-layer="title" style={homepageElementStyle(collaborationsSection, "title")}>
                {collaborationsSection.title}
              </h2>

              {collaborationsSection.description && (
                <p className="homepage-copy-description text-neutral-300 font-light mt-6 leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(collaborationsSection, "description")}>
                  {collaborationsSection.description}
                </p>
              )}

              {collaborationsSection.buttonText && (
                <Link
                  href={collaborationsSection.buttonLink || "/collaborations"}
                  className="inline-block mt-8 bg-amber-400 text-black px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury hover:bg-amber-300 transition shadow-xl shadow-amber-400/10" data-homepage-layer="button" style={homepageElementStyle(collaborationsSection, "button")}
                >
                  {collaborationsSection.buttonText} →
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

</div>
            {/* =====================================================
          OUTFIT BUILDER
      ===================================================== */}

<div data-homepage-order="outfit-builder" style={{ order: orderOf("outfit-builder") }}>
            {outfit?.enabled !== false && (
        <section data-homepage-section="outfit-builder" className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-24">
          <div className="rounded-3xl bg-neutral-950/80 border border-white/[0.08] overflow-hidden backdrop-blur-md">
            <div className="grid md:grid-cols-2 min-h-[500px]">

              <div className="relative flex items-center justify-center bg-gradient-to-b from-neutral-900 to-black p-8">
                <div className="relative w-48 h-[360px]">
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-20 h-20 rounded-full bg-neutral-800 border border-white/10" />
                  <div className="absolute top-16 left-1/2 -translate-x-1/2 w-36 h-56 rounded-[45%] bg-neutral-800/80 border border-white/10" />
                  <div className="absolute top-28 left-1/2 -translate-x-[105%] w-12 h-44 rounded-full bg-neutral-800 rotate-[8deg] border border-white/10" />
                  <div className="absolute top-28 left-1/2 translate-x-[5%] w-12 h-44 rounded-full bg-neutral-800 -rotate-[8deg] border border-white/10" />
                </div>
              </div>

              <div className="p-8 lg:p-14 flex flex-col justify-center">

                {outfit.subtitle && (
                  <p className="text-[10px] font-bold tracking-couture uppercase mb-3 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(outfit, "subtitle")}>
                    {outfit.subtitle}
                  </p>
                )}

                <h2 className="text-3xl sm:text-5xl font-editorial font-light text-white leading-tight" data-homepage-layer="title" style={homepageElementStyle(outfit, "title")}>
                  {outfit.title}
                </h2>

                {outfit.description && (
                  <p className="text-neutral-400 font-light mt-4 leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(outfit, "description")}>
                    {outfit.description}
                  </p>
                )}

                {outfit.buttonText && (
                  <Link
                    href={outfit.buttonLink || "/outfit-builder"}
                    className="mt-8 inline-block px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury text-center bg-amber-400 text-black hover:bg-amber-300 transition shadow-xl shadow-amber-400/10" data-homepage-layer="button" style={homepageElementStyle(outfit, "button")}
                  >
                    {outfit.buttonText} →
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

</div>
            {/* =====================================================
          NEW ARRIVALS
      ===================================================== */}

<div data-homepage-order="new-arrivals" style={{ order: orderOf("new-arrivals") }}>
            {arrivals?.enabled !== false && (
        <section data-homepage-section="new-arrivals" className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 border-b border-white/[0.06] pb-4">

            <div>
              {arrivals.subtitle && (
                <p className="text-[9px] font-bold tracking-couture uppercase mb-2 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(arrivals, "subtitle")}>
                  {arrivals.subtitle}
                </p>
              )}

              <h2 className="text-3xl sm:text-5xl font-editorial font-light text-white" data-homepage-layer="title" style={homepageElementStyle(arrivals, "title")}>
                {arrivals.title}
              </h2>
            </div>

            {arrivals.buttonText && (
              <Link
                href={arrivals.buttonLink || "/catalog"}
                className="mt-4 md:mt-0 text-xs font-bold uppercase tracking-luxury text-neutral-400 hover:text-white transition" data-homepage-layer="button" style={homepageElementStyle(arrivals, "button")}
              >
                {arrivals.buttonText} →
              </Link>
            )}
          </div>

          <ProductRail
            products={newArrivals}
            variantMode="standard"
            emptyText="New arrivals will appear here once products are added."
          />
        </section>
      )}

</div>
            {/* =====================================================
          STORY
      ===================================================== */}

<div data-homepage-order="story" style={{ order: orderOf("story") }}>
            {story?.enabled !== false && (
        <section data-homepage-section="story" className="relative min-h-[65vh] flex items-center justify-center text-center mt-16 border-y border-white/[0.08]">

          <SectionImage
            section={story}
            className="absolute inset-0 w-full h-full object-cover"
          />

          {!hasSectionImage(story) && (
            <div className="absolute inset-0 bg-neutral-950" />
          )}

          <div data-homepage-overlay className="absolute inset-0 bg-black/75" />

          <div className="verane-homepage-copy relative z-10 max-w-2xl px-5" data-position={story?.contentPosition || "center"} style={homepageCopyStyle(story)}>

            {story.subtitle && (
              <p className="text-[10px] font-bold tracking-couture uppercase mb-4 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(story, "subtitle")}>
                {story.subtitle}
              </p>
            )}

            <h2 className="homepage-copy-title text-4xl sm:text-6xl font-editorial font-light text-white leading-tight" data-homepage-layer="title" style={homepageElementStyle(story, "title")}>
              {story.title}
            </h2>

            {story.description && (
              <p className="text-neutral-300 font-light mt-6 leading-relaxed" data-homepage-layer="description" style={homepageElementStyle(story, "description")}>
                {story.description}
              </p>
            )}

            {story.buttonText && (
              <Link
                href={story.buttonLink || "/about"}
                className="inline-block mt-8 border border-white/20 px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury text-white hover:bg-white hover:text-black transition" data-homepage-layer="button" style={homepageElementStyle(story, "button")}
              >
                {story.buttonText}
              </Link>
            )}
          </div>
        </section>
      )}

</div>
            {/* =====================================================
          NEWSLETTER
      ===================================================== */}

<div data-homepage-order="newsletter" style={{ order: orderOf("newsletter") }}>
            {newsletter?.enabled !== false && (
        <section data-homepage-section="newsletter" className="relative max-w-3xl mx-auto px-5 py-28 text-center">

          {newsletter.subtitle && (
            <p className="text-[10px] font-bold tracking-couture uppercase mb-3 text-amber-400" data-homepage-layer="subtitle" style={homepageElementStyle(newsletter, "subtitle")}>
              {newsletter.subtitle}
            </p>
          )}

          <h2 className="text-3xl sm:text-5xl font-editorial font-light text-white" data-homepage-layer="title" style={homepageElementStyle(newsletter, "title")}>
            {newsletter.title}
          </h2>

          {newsletter.description && (
            <p className="text-neutral-400 font-light text-sm mt-4 mb-8" data-homepage-layer="description" style={homepageElementStyle(newsletter, "description")}>
              {newsletter.description}
            </p>
          )}

          <form
            className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto"
            action="/api/subscribe"
            method="POST"
          >
            <input
              type="email"
              name="email"
              placeholder="Your email address"
              required
              className="flex-1 bg-neutral-900/90 border border-white/10 rounded-full px-5 py-3.5 text-sm text-white placeholder-neutral-600 outline-none focus:border-amber-400/50 transition"
            />

            <button
              type="submit"
              className="px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-luxury bg-amber-400 text-black hover:bg-amber-300 transition shadow-lg shadow-amber-400/10" data-homepage-layer="button" style={homepageElementStyle(newsletter, "button")}
            >
              {newsletter.buttonText || "Subscribe"}
            </button>
          </form>
        </section>
      )}

</div>
            <div style={{ order: 1000 }}><SiteFooter /></div>
    </main>
  );
}
