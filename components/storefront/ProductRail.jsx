"use client";

import ProductCard from "@/components/storefront/ProductCard";

export default function StorefrontProductRail({
  products = [],
  variantMode = "standard",
  emptyText = "No products available yet.",
}) {
  if (!Array.isArray(products) || products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 bg-neutral-950/40 px-6 py-16 text-center">
        <p className="text-sm font-light text-neutral-500">{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        className="flex gap-4 md:gap-6 overflow-x-auto snap-x snap-mandatory pb-6 pr-5 scrollbar-hide overscroll-x-contain"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {products.map((product, index) => (
          <div
            key={product.id}
            className="shrink-0 snap-start w-[72vw] sm:w-[42vw] md:w-[30vw] lg:w-[23vw]"
          >
            <ProductCard product={product} variant={variantMode} priority={index < 2} />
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
