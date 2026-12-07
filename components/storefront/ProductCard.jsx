"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { productRequiresOptions, getProductStockStatus } from "@/lib/product-options";

/* Module-scoped singleton promise to collapse concurrent /api/wishlist fetches into 1 request */
let globalWishlistPromise = null;

function getSharedWishlistSet() {
  if (!globalWishlistPromise) {
    globalWishlistPromise = fetch("/api/wishlist", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const set = new Set();
        if (Array.isArray(data?.wishlist)) {
          data.wishlist.forEach((item) => {
            if (item?.productId) set.add(item.productId);
          });
        }
        return set;
      })
      .catch((err) => {
        console.error("Shared wishlist fetch error:", err);
        return new Set();
      });
  }
  return globalWishlistPromise;
}

function getProductOptionGroups(product) {
  if (Array.isArray(product?.optionGroups)) return product.optionGroups;
  if (typeof product?.optionGroups === "string") {
    try { const parsed = JSON.parse(product.optionGroups); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
}
function getVariantOptionLabel(variant) {
  return variant?.size || variant?.name || variant?.value || variant?.label || "";
}
function getProductPrimaryImage(images) {
  if (!images) return null;

  try {
    if (Array.isArray(images)) return images[0] || null;

    if (typeof images === "string") {
      const parsed = JSON.parse(images);
      if (Array.isArray(parsed)) return parsed[0] || null;
      if (typeof parsed === "string") return parsed;
    }
  } catch {
    if (typeof images === "string") {
      const first = images
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)[0];
      return first || null;
    }
  }

  return null;
}

function getBrandDisplayName(brand) {
  if (brand === "UTHY_LUXURY") return "UTHY LUXURY";
  if (brand === "ALOMZIEE_FOOTIES") return "ALOMZIEE FOOTIES";
  return brand || "VÉRANE";
}

function formatPriceNaira(price) {
  const number = Number(price || 0);
  return "₦" + number.toLocaleString("en-NG");
}

function HeartIcon({ filled }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={filled ? 1.5 : 1.8}
        d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z"
      />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="h-4 w-4 animate-spin text-current" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" strokeDasharray="20 40" />
    </svg>
  );
}

/**
 * Universal Storefront ProductCard component supporting:
 * - `standard`: Balanced editorial product presentation
 * - `uthy`: Couture / fashion house presentation with portrait focus, serif display, and minimalist metadata
 * - `alomziee`: Handcrafted / footwear presentation with clean square silhouette focus and detail highlights
 *
 * All interactive controls (<button>) are positioned as sibling overlays OUTSIDE <Link> tags
 * to avoid invalid nested interactive HTML elements.
 *
 * @param {Object} props
 * @param {Object} props.product - The product database object or DTO
 * @param {"standard"|"uthy"|"alomziee"} [props.variant="standard"] - Card visual presentation mode
 * @param {boolean} [props.priority=false] - Eager image loading for top-of-page products
 * @param {string} [props.className=""] - Additional container CSS classes
 */
export default function ProductCard({
  product,
  variant = "standard",
  priority = false,
  className = "",
}) {
  const router = useRouter();
  const [wishlisted, setWishlisted] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const [variationOpen, setVariationOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [selectedOptions, setSelectedOptions] = useState({});
  const [selectedQuantity, setSelectedQuantity] = useState(1);

  useEffect(() => {
    let cancelled = false;

    if (product?.id) {
      getSharedWishlistSet().then((set) => {
        if (!cancelled) setWishlisted(set.has(product.id));
      });
    }

    const handleWishlistUpdated = (event) => {
      if (event?.detail && event.detail.productId === product?.id && !cancelled) {
        setWishlisted(Boolean(event.detail.wishlisted));
      }
    };

    window.addEventListener("wishlist-updated", handleWishlistUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener("wishlist-updated", handleWishlistUpdated);
    };
  }, [product?.id]);

  if (!product) return null;

  const image = getProductPrimaryImage(product.images);
  const stockStatus = getProductStockStatus(product);
  const requiresOptions = productRequiresOptions(product);
  const requiresProductPage = Boolean(product?.customSizingEnabled || (product?.sizeType && product.sizeType !== "none" && !(product.variants || []).length));
  const isSoldOut = stockStatus.isSoldOut;
  const brandName = getBrandDisplayName(product.brand);

  const toggleWishlist = async (event) => {
    event.preventDefault();

    if (!product?.id || wishlistLoading) return;

    const previousState = wishlisted;
    setWishlisted(!previousState);
    setWishlistLoading(true);

    try {
      const response = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setWishlisted(previousState);
        router.push("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(data?.error || "Wishlist update failed");
      }

      const isNowWishlisted = Boolean(data.wishlisted);
      setWishlisted(isNowWishlisted);
      globalWishlistPromise = null;

      // Broadcast wishlist state change to all mounted cards
      window.dispatchEvent(
        new CustomEvent("wishlist-updated", {
          detail: { productId: product.id, wishlisted: isNowWishlisted },
        })
      );
    } catch (error) {
      console.error("Wishlist action error:", error);
      setWishlisted(previousState);
    } finally {
      setWishlistLoading(false);
    }
  };

  const handleQuickAction = (event) => {
    // These controls sit over cards in rails/grids. Stop both default link
    // navigation and ancestor click handlers before opening the sheet.
    event?.preventDefault?.();
    event?.stopPropagation?.();

    if (!product?.id || isSoldOut || cartBusy) return;

    if (requiresOptions) {
      const variants = Array.isArray(product.variants) ? product.variants : [];
      const firstVariant = variants.find((variant) => Number(variant.stock ?? 1) > 0) || variants[0];
      setSelectedSize(firstVariant?.size || "");
      setSelectedColor(firstVariant?.color?.name || product.productColors?.[0]?.name || "");
      setSelectedVariantId(firstVariant?.id || "");
      setSelectedOptions({});
      setSelectedQuantity(1);
      setVariationOpen(true);
      return;
    }

    setCartBusy(true);

    try {
      let cart;
      try {
        cart = JSON.parse(
          localStorage.getItem("cart") || '{"items":[],"total":0,"event":"Verane"}'
        );
      } catch {
        cart = { items: [], total: 0, event: "Verane" };
      }

      if (!Array.isArray(cart.items)) cart.items = [];

      const cartItemKey = `${product.id}||||`;
      const inventory = Math.max(0, Number(product.inventory ?? 0));

      const existing = cart.items.find(
        (item) => (item?.cartItemKey || `${item?.id}||||`) === cartItemKey
      );

      if (existing) {
        existing.cartItemKey = cartItemKey;
        existing.qty = Math.min(
          Number(existing.qty || 0) + 1,
          inventory > 0 ? inventory : Number(existing.qty || 0) + 1
        );
      } else {
        cart.items.push({
          ...product,
          cartItemKey,
          qty: 1,
        });
      }

      cart.total = cart.items.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0),
        0
      );

      localStorage.setItem("cart", JSON.stringify(cart));
      window.dispatchEvent(new CustomEvent("cart-updated"));

      setCartAdded(true);
      setTimeout(() => setCartAdded(false), 1200);
    } catch (error) {
      console.error("Quick add error:", error);
    } finally {
      setTimeout(() => setCartBusy(false), 300);
    }
  };

  const confirmVariationAdd = () => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const colors = Array.isArray(product.productColors) ? product.productColors : [];
    const chosenVariant = variants.find((variant) =>
      (!selectedSize || getVariantOptionLabel(variant) === selectedSize) &&
      (!selectedColor || (variant.color?.name || colors.find((color) => color.id === variant.colorId)?.name) === selectedColor)
    ) || variants.find((variant) => variant.id === selectedVariantId);
    const color = colors.find((item) => item.name === selectedColor);
    const optionGroups = getProductOptionGroups(product);
    const missingRequiredOption = optionGroups.some((group) => group.required !== false && !selectedOptions[group.name]);
    const hasSizes = variants.some((variant) => getVariantOptionLabel(variant));
    const hasColors = colors.length > 0 || variants.some((variant) => variant.colorId || variant.color);
    if ((hasSizes && !selectedSize) || (hasColors && !selectedColor) || (variants.length && !chosenVariant) || missingRequiredOption) return;

    setCartBusy(true);
    try {
      let cart;
      try { cart = JSON.parse(localStorage.getItem("cart") || '{"items":[],"total":0,"event":"Verane"}'); }
      catch { cart = { items: [], total: 0, event: "Verane" }; }
      if (!Array.isArray(cart.items)) cart.items = [];
      const cartItemKey = [product.id, chosenVariant?.id || "", selectedColor, selectedSize, JSON.stringify(selectedOptions)].join("|");
      const existing = cart.items.find((item) => item.cartItemKey === cartItemKey);
      const stock = Math.max(0, Number(chosenVariant?.stock ?? product.inventory ?? 0));
      const requestedQuantity = Math.max(1, Number(selectedQuantity) || 1);
      if (existing) existing.qty = Math.min(Number(existing.qty || 0) + requestedQuantity, stock > 0 ? stock : Number(existing.qty || 0) + requestedQuantity);
      else cart.items.push({ ...product, cartItemKey, qty: Math.min(requestedQuantity, stock > 0 ? stock : requestedQuantity), variantId: chosenVariant?.id || null, selectedColor: selectedColor || null, selectedColorHex: color?.hex || chosenVariant?.color?.hex || null, selectedSize: selectedSize || null, selectedOptions: { ...selectedOptions } });
      cart.total = cart.items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0);
      localStorage.setItem("cart", JSON.stringify(cart));
      window.dispatchEvent(new CustomEvent("cart-updated"));
      setVariationOpen(false);
      setCartAdded(true);
      setTimeout(() => setCartAdded(false), 1200);
    } catch (error) { console.error("Variation quick add error:", error); }
    finally { setCartBusy(false); }
  };

  // Aspect Ratio & Variant-Specific Styling
  const imageAspectClass =
    variant === "uthy"
      ? "aspect-[3/4]"
      : variant === "alomziee"
      ? "aspect-square"
      : "aspect-[4/5]";

  const cardBorderClass =
    variant === "uthy"
      ? "border-white/[0.06] hover:border-amber-400/30"
      : variant === "alomziee"
      ? "border-white/[0.08] hover:border-white/30"
      : "border-white/[0.06] hover:border-amber-400/25";

  return (
    <>
    <div className={`verane-product-card group relative flex flex-col justify-between h-full ${className}`}>
      {/* IMAGE CONTAINER WITH NON-NESTED OVERLAYS */}
      <div className="relative w-full">
        <Link
          href={`/product/${product.id}`}
          className={`block relative w-full overflow-hidden rounded-2xl bg-neutral-950 border ${cardBorderClass} transition duration-500 ${imageAspectClass}`}
        >
          {image ? (
            <img
              src={image}
              alt={product.name || "VÉRANE Piece"}
              loading={priority ? "eager" : "lazy"}
              decoding={priority ? "sync" : "async"}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-neutral-900 to-black text-white/20">
              <span className="text-4xl font-editorial font-light tracking-widest">V</span>
            </div>
          )}

          {/* Vignette Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

          {/* Badges Top Left */}
          <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5 pointer-events-none">
            <span
              className={`rounded-full border px-2.5 py-1 text-[8px] font-bold uppercase tracking-couture backdrop-blur-md shadow-sm ${stockStatus.colorClass}`}
            >
              {stockStatus.label}
            </span>
          </div>
        </Link>

        {/* Wishlist Button Overlay — SIBLING of <Link>, not a child */}
        <div className="absolute right-3 top-3 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={toggleWishlist}
            disabled={wishlistLoading}
            aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
            className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-xl transition-all duration-300 ${
              wishlisted
                ? "border-white bg-white text-black scale-105"
                : "border-white/15 bg-black/60 text-white/70 hover:border-white/40 hover:bg-black/90 hover:text-white"
            } ${wishlistLoading ? "opacity-60 cursor-wait" : ""}`}
          >
            {wishlistLoading ? <SpinnerIcon /> : <HeartIcon filled={wishlisted} />}
          </button>
        </div>

        {/* Desktop Quick Add Bar Overlay — SIBLING of <Link>, not a child */}
        {!isSoldOut && (
          <div className="absolute inset-x-3 bottom-3 z-20 hidden md:block opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300 pointer-events-auto">
            <button
              type="button"
              onClick={(event) => handleQuickAction(event)}
              onPointerDown={(event) => event.stopPropagation()}
              disabled={cartBusy}
              className={`w-full py-2.5 px-4 rounded-full text-[9px] font-black uppercase tracking-luxury transition-all duration-300 shadow-xl ${
                cartAdded
                  ? "bg-emerald-400 text-black"
                  : "bg-white text-black hover:bg-amber-400 hover:scale-[1.01]"
              }`}
            >
              {cartBusy
                ? "Processing..."
                : cartAdded
                ? "Added to Bag"
                : requiresOptions
                ? "CHECK OPTIONS"
                : "QUICK ADD TO CART"}
            </button>
          </div>
        )}
      </div>

      {/* METADATA & INFORMATION */}
      <div className="pt-3.5 px-0.5 flex flex-col flex-1 justify-between">
        <Link href={`/product/${product.id}`} className="block group-hover:opacity-95">
          <p className="text-[9px] font-bold uppercase tracking-couture text-amber-400/90 mb-1">
            {brandName}
          </p>

          <h3
            className={`text-sm md:text-base font-medium text-neutral-100 tracking-tight leading-tight line-clamp-1 ${
              variant === "uthy" ? "font-editorial text-base md:text-lg" : ""
            }`}
          >
            {product.name}
          </h3>

          <div className="mt-1.5 flex items-center justify-between">
            <p className="text-sm md:text-base font-semibold text-white">
              {formatPriceNaira(product.price)}
            </p>

            {product.category && (
              <span className="text-[9px] font-semibold uppercase tracking-luxury text-neutral-500">
                {product.category}
              </span>
            )}
          </div>
        </Link>

        {/* Mobile Quick Action Button — OUTSIDE Link */}
        {!isSoldOut && (
          <div className="mt-3 md:hidden pointer-events-auto">
            <button
              type="button"
              onClick={(event) => handleQuickAction(event)}
              onPointerDown={(event) => event.stopPropagation()}
              disabled={cartBusy}
              className={`w-full py-2 px-3 rounded-full text-[9px] font-bold uppercase tracking-luxury border transition ${
                cartAdded
                  ? "border-emerald-400 bg-emerald-400 text-black"
                  : "border-white/15 bg-white/[0.04] text-neutral-200 hover:border-amber-400/50 hover:bg-amber-400 hover:text-black"
              }`}
            >
              {cartBusy
                ? "..."
                : cartAdded
                ? "Added"
                : requiresOptions
                ? "OPTIONS"
                : "ADD TO CART"}
            </button>
          </div>
        )}
      </div>
    </div>
      {variationOpen && createPortal((
        <div
          className="verane-variation-backdrop fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4"
          style={{ position: "fixed", inset: 0, zIndex: 2147483000, display: "flex", alignItems: "flex-end", justifyContent: "center", background: "rgba(0,0,0,.76)", padding: "0 0 env(safe-area-inset-bottom, 0px)" }}
          role="dialog"
          aria-modal="true"
          aria-label={`Choose options for ${product.name}`}
          onClick={() => setVariationOpen(false)}
        >
          <section
            className="verane-variation-modal verane-temu-sheet flex w-full max-w-xl flex-col overflow-hidden rounded-t-[26px] border shadow-2xl sm:rounded-[26px]"
            style={{ position: "relative", width: "100%", maxWidth: 576, maxHeight: "min(91dvh, 820px)", overflow: "hidden", display: "flex", flexDirection: "column", borderRadius: "26px 26px 0 0", border: "1px solid rgba(236,218,195,.24)", background: "#171411", color: "#f3ede4", boxShadow: "0 -12px 60px rgba(0,0,0,.45)" }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="verane-temu-sheet-scroll min-h-0 flex-1 overflow-y-auto">
              <div className="verane-temu-sheet-top sticky top-0 z-10 flex items-center justify-between px-5 pb-3 pt-3">
                <span className="verane-temu-sheet-handle" />
                <button type="button" onClick={() => setVariationOpen(false)} aria-label="Close options" className="verane-temu-close">×</button>
              </div>

              <div className="flex gap-4 px-5 pb-5">
                <div className="verane-temu-product-image">
                  {image ? <img src={image} alt={product.name || "Product"} /> : <span>V</span>}
                </div>
                <div className="min-w-0 flex-1 self-end pb-1">
                  <p className="verane-temu-brand">{brandName}</p>
                  <h3 className="mt-1 line-clamp-2 text-base font-semibold">{product.name}</h3>
                  <p className="mt-2 text-xl font-bold">{formatPriceNaira(product.price)}</p>
                  {product.category && <p className="mt-1 text-[10px] opacity-65">{product.category}</p>}
                  <p className="mt-1 text-[11px] opacity-60">Select your preferred options</p>
                </div>
              </div>
              {product.description && (
                <p className="px-5 pb-4 text-xs leading-5 opacity-75">{product.description}</p>
              )}

              <div className="verane-temu-divider" />

              {(Array.isArray(product.productColors) && product.productColors.length > 0) && (
                <section className="px-5 py-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="verane-variation-heading">Colour</p>
                    <span className="verane-temu-selection">{selectedColor || "Choose a colour"}</span>
                  </div>
                  <div className="verane-variation-colours">
                    {product.productColors.map((color) => {
                      const colorVariants = (product.variants || []).filter((v) => v.colorId === color.id || v.color?.name === color.name);
                      const unavailable = colorVariants.length > 0 && colorVariants.every((v) => Number(v.stock ?? 0) <= 0);
                      return (
                        <button
                          type="button"
                          key={color.id}
                          disabled={unavailable}
                          aria-pressed={selectedColor === color.name}
                          onClick={() => {
                            setSelectedColor(color.name);
                            const match = (product.variants || []).find((v) =>
                              (v.colorId === color.id || v.color?.name === color.name) &&
                              (!selectedSize || getVariantOptionLabel(v) === selectedSize) &&
                              Number(v.stock ?? 1) > 0
                            );
                            setSelectedVariantId(match?.id || "");
                          }}
                          className={`verane-variation-colour ${selectedColor === color.name ? "is-selected" : ""} ${unavailable ? "is-unavailable" : ""}`}
                        >
                          <span className="verane-variation-swatch" style={{ background: color.hex }} />
                          <span className="verane-variation-name">{color.name}</span>
                          <span className="verane-variation-state">{unavailable ? "Sold out" : selectedColor === color.name ? "Selected" : "Select"}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {(Array.isArray(product.variants) && product.variants.some((v) => getVariantOptionLabel(v))) && (
                <section className="px-5 py-5">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="verane-variation-heading">{(product.variants || []).some((v) => v.size) ? "Size" : "Option"}</p>
                    <span className="verane-temu-selection">{selectedSize || "Choose an option"}</span>
                  </div>
                  <div className="verane-variation-sizes">
                    {[...new Set(product.variants
                      .filter((v) => !selectedColor || !v.colorId || (product.productColors || []).find((c) => c.id === v.colorId)?.name === selectedColor || v.color?.name === selectedColor)
                      .map(getVariantOptionLabel).filter(Boolean))]
                      .map((size) => {
                        const sizeVariants = product.variants.filter((v) =>
                          getVariantOptionLabel(v) === size &&
                          (!selectedColor || !v.colorId || (product.productColors || []).find((c) => c.id === v.colorId)?.name === selectedColor || v.color?.name === selectedColor)
                        );
                        const unavailable = sizeVariants.length > 0 && sizeVariants.every((v) => Number(v.stock ?? 0) <= 0);
                        return (
                          <button
                            type="button"
                            key={size}
                            disabled={unavailable}
                            aria-pressed={selectedSize === size}
                            onClick={() => {
                              setSelectedSize(size);
                              const match = product.variants.find((v) =>
                                getVariantOptionLabel(v) === size &&
                                (!selectedColor || !v.colorId || (product.productColors || []).find((c) => c.id === v.colorId)?.name === selectedColor || v.color?.name === selectedColor) &&
                                Number(v.stock ?? 1) > 0
                              );
                              setSelectedVariantId(match?.id || "");
                            }}
                            className={`verane-variation-option ${selectedSize === size ? "is-selected" : ""} ${unavailable ? "is-unavailable" : ""}`}
                          >
                            {size}
                          </button>
                        );
                      })}
                  </div>
                </section>
              )}

              {getProductOptionGroups(product).map((group, index) => (
                <section key={`${group.name}-${index}`} className="px-5 py-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="verane-variation-heading">{group.name}</p>
                    <span className="verane-temu-selection">{group.required === false ? "Optional" : selectedOptions[group.name] || "Required"}</span>
                  </div>
                  <div className="verane-variation-sizes">
                    {(group.options || []).map((option) => (
                      <button
                        type="button"
                        key={option}
                        aria-pressed={selectedOptions[group.name] === option}
                        onClick={() => setSelectedOptions((current) => ({ ...current, [group.name]: option }))}
                        className={`verane-variation-option ${selectedOptions[group.name] === option ? "is-selected" : ""}`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </section>
              ))}

              {requiresProductPage && (
                <div className="mx-5 mb-4 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 opacity-75">
                  {product.customSizingEnabled ? "This piece requires custom measurements." : "This product needs size details that are not available in this quick selector."}
                  {" "}Continue to the product page to complete your selection.
                </div>
              )}

              <div className="verane-temu-quantity-row mx-5 mb-5 flex items-center justify-between rounded-xl px-4 py-3">
                <div><p className="text-sm font-semibold">Quantity</p><p className="mt-0.5 text-[10px] opacity-60">Choose how many to add</p></div>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Decrease quantity" disabled={selectedQuantity <= 1} onClick={() => setSelectedQuantity((q) => Math.max(1, q - 1))}>−</button>
                  <span className="min-w-4 text-center text-sm font-bold">{selectedQuantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={selectedQuantity >= Math.max(1, Number((product.variants || []).find((v) => v.id === selectedVariantId)?.stock ?? product.inventory ?? 1))} onClick={() => setSelectedQuantity((q) => q + 1)}>+</button>
                </div>
              </div>
            </div>

            <div className="verane-temu-sheet-footer px-5 pb-[max(18px,env(safe-area-inset-bottom))] pt-4">
              <button
                type="button"
                onClick={() => requiresProductPage ? router.push(`/product/${product.id}`) : confirmVariationAdd()}
                disabled={cartBusy || (!requiresProductPage && (
                  ((product.variants || []).some((v) => getVariantOptionLabel(v)) && !selectedSize) ||
                  ((product.productColors || []).length > 0 && !selectedColor) ||
                  ((product.variants || []).length > 0 && !selectedVariantId) ||
                  getProductOptionGroups(product).some((group) => group.required !== false && !selectedOptions[group.name])
                ))}
                className="verane-variation-submit w-full rounded-full px-5 py-4 text-xs font-bold uppercase tracking-[.16em] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {requiresProductPage ? "Complete on product page" : cartBusy ? "Adding to bag…" : `Add ${selectedQuantity} to bag · ${formatPriceNaira(Number(product.price || 0) * selectedQuantity)}` }
              </button>
              <p className="mt-2 text-center text-[10px] opacity-50">Your selected options will be saved with this item.</p>
            </div>
          </section>
        </div>
      ), document.body)}
    </>
  );
}
