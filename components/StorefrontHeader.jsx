"use client";

import { useEffect, useState, useRef, Suspense } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import StorefrontThemeToggle from "@/components/StorefrontThemeToggle";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

function getBrandDisplayName(brand) {
  if (brand === "UTHY_LUXURY") return "UTHY LUXURY";
  if (brand === "ALOMZIEE_FOOTIES") return "ALOMZIEE FOOTIES";
  return brand || "VÉRANE";
}

function StorefrontHeaderInner() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [account, setAccount] = useState(null);
  const [settings, setSettings] = useState({});
  const [cartCount, setCartCount] = useState(0);

  const searchDebounceRef = useRef(null);
  const searchAbortControllerRef = useRef(null);

  const searchParamsKey = searchParams?.toString() || "";
  const brandParam = searchParams?.get("brand") || "";
  const urlSearchParam = searchParams?.get("search") || searchParams?.get("q") || "";

  useEffect(() => {
    loadSettings();
    loadSession();
    updateCartCount();

    const handleStorage = () => {
      updateCartCount();
    };

    const handleCartUpdate = () => {
      updateCartCount();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("cart-updated", handleCartUpdate);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("cart-updated", handleCartUpdate);
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname, searchParamsKey]);

  useEffect(() => {
    if (urlSearchParam && search !== urlSearchParam) {
      setSearch(urlSearchParam);
    }
  }, [urlSearchParam]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (searchOpen) {
          setSearchOpen(false);
        } else if (menuOpen) {
          setMenuOpen(false);
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, searchOpen]);

  /* -------------------------------------------------------
     LIVE SEARCH DEBOUNCE & FETCH LOGIC
  ------------------------------------------------------- */

  useEffect(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (searchAbortControllerRef.current) {
      searchAbortControllerRef.current.abort();
      searchAbortControllerRef.current = null;
    }

    const query = search.trim();

    if (!searchOpen || !query) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);

    searchDebounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortControllerRef.current = controller;

      try {
        const url = `/api/products?search=${encodeURIComponent(query)}&limit=5`;
        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          setSearchResults([]);
          return;
        }

        const data = await response.json();
        if (Array.isArray(data)) {
          setSearchResults(data);
        } else {
          setSearchResults([]);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Live search request failed:", error);
          setSearchResults([]);
        }
      } finally {
        if (searchAbortControllerRef.current === controller) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      if (searchAbortControllerRef.current) {
        searchAbortControllerRef.current.abort();
      }
    };
  }, [search, searchOpen]);

  async function loadSettings() {
    try {
      const response = await fetch("/api/settings", {
        cache: "no-store",
      });

      if (!response.ok) return;

      const data = await response.json();
      setSettings(data || {});
    } catch (error) {
      console.error("Failed loading settings", error);
    }
  }

  async function loadSession() {
    try {
      const response = await fetch("/api/auth/session", {
        cache: "no-store",
      });

      if (!response.ok) {
        setAccount(null);
        return;
      }

      const data = await response.json();
      setAccount(data?.user || null);
    } catch {
      setAccount(null);
    }
  }

  function updateCartCount() {
    try {
      const cart = JSON.parse(
        localStorage.getItem("cart") || '{"items":[]}'
      );

      const count = Array.isArray(cart.items)
        ? cart.items.reduce(
            (total, item) => total + Number(item.qty || item.quantity || 0),
            0
          )
        : 0;

      setCartCount(count);
    } catch {
      setCartCount(0);
    }
  }

  function handleSearchSubmit(event) {
    event.preventDefault();

    const value = search.trim();
    if (!value) return;

    setSearchOpen(false);
    setMenuOpen(false);

    const params = new URLSearchParams();
    params.set("search", value);
    if (brandParam) {
      params.set("brand", brandParam);
    }

    router.push(`/catalog?${params.toString()}`);
  }

  function handleSelectSearchResult(productId) {
    setSearchOpen(false);
    setMenuOpen(false);
    router.push(`/product/${productId}`);
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
      });
    } catch {}

    setAccount(null);
    setMenuOpen(false);

    router.push("/");
    router.refresh();
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  /* -------------------------------------------------------
     ACTIVE STATE DETECTION LOGIC
  ------------------------------------------------------- */

  function isHomeActive() {
    return pathname === "/";
  }

  function isShopActive() {
    if (pathname === "/catalog") {
      return !brandParam;
    }
    return false;
  }

  function isOutfitActive() {
    return pathname?.startsWith("/outfit-builder");
  }

  function isAlomzieeActive() {
    return (
      pathname?.includes("ALOMZIEE_FOOTIES") ||
      pathname === "/alomziee" ||
      brandParam === "ALOMZIEE_FOOTIES"
    );
  }

  function isUthyActive() {
    return (
      pathname?.includes("UTHY_LUXURY") ||
      pathname === "/uthy" ||
      brandParam === "UTHY_LUXURY"
    );
  }

  function isAccountActive() {
    return (
      pathname?.startsWith("/account") ||
      pathname?.startsWith("/orders") ||
      pathname?.startsWith("/login") ||
      pathname?.startsWith("/join") ||
      pathname?.startsWith("/welcome")
    );
  }

  return (
    <>
      {/* =====================================================
          ANNOUNCEMENT BAR
      ===================================================== */}

      {settings.announcementEnabled === "true" && settings.announcementText && (
        <div
          className="text-black text-[9px] sm:text-[10px] uppercase tracking-[0.25em] text-center py-2.5 px-4 font-semibold z-[60] relative"
          style={{
            backgroundColor: "var(--store-accent)",
          }}
        >
          {settings.announcementText}
        </div>
      )}

      {/* =====================================================
          MAIN HEADER (Top Header across Desktop & Mobile)
      ===================================================== */}

      <header className="verane-site-header sticky top-0 z-50 backdrop-blur-xl border-b">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 lg:px-10">
          <div className="h-[70px] sm:h-[76px] flex items-center justify-between gap-4">

            {/* =================================================
                MOBILE TOP HEADER LEFT: HAMBURGER
            ================================================= */}

            <div className="flex items-center gap-2 lg:hidden flex-1">
              <button
                type="button"
                onClick={() => setMenuOpen((current) => !current)}
                data-mobile-menu-toggle
                aria-haspopup="true"
                className="verane-menu-toggle"
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-controls="verane-mobile-menu"
                aria-expanded={menuOpen}
              >
                <svg className="verane-menu-toggle__icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17" />}
                </svg>
              </button>
            </div>

            {/* =================================================
                DESKTOP LEFT NAVIGATION
            ================================================= */}

            <nav className="hidden lg:flex items-center gap-7 flex-1">
              <Link
                href="/"
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition ${
                  isHomeActive() ? "text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                Home
              </Link>

              <Link
                href="/catalog"
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition ${
                  isShopActive() ? "text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                Shop
              </Link>

              <Link
                href="/storefront/UTHY_LUXURY"
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition ${
                  isUthyActive() ? "text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                <span className="inline-flex items-center gap-2"><img src="/brand-logos/uthy-luxury.svg" alt="" className="brand-identity-logo h-6 w-6 object-contain" />{settings.uthyName || "UTHY Luxury"}</span>
              </Link>

              <Link
                href="/storefront/ALOMZIEE_FOOTIES"
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition ${
                  isAlomzieeActive() ? "text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                <span className="inline-flex items-center gap-2"><img src="/brand-logos/alomziee-footies.svg" alt="" className="brand-identity-logo h-6 w-6 object-contain" />{settings.alomzieeName || "Alomziee Footies"}</span>
              </Link>

              <Link
                href="/outfit-builder"
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition ${
                  isOutfitActive() ? "text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                Outfit Builder
              </Link>
            </nav>

            {/* =================================================
                CENTER BRAND / LOGO (Mobile & Desktop)
            ================================================= */}

            <Link
              href="/"
              className="flex flex-col items-center justify-center text-center group py-1"
              onClick={closeMenu}
            >
              {settings.logo ? (
                <img
                  src={settings.logo}
                  alt={settings.siteName || "VÉRANE"}
                  className="verane-header-logo h-7 sm:h-9 w-auto max-w-[160px] object-contain transition-opacity group-hover:opacity-85"
                />
              ) : (
                <span
                  className="text-lg sm:text-2xl font-black tracking-[0.22em] transition-opacity group-hover:opacity-85"
                  style={{
                    color: "var(--store-accent)",
                  }}
                >
                  {settings.siteName || "VÉRANE"}
                </span>
              )}

              <span className="brand-house-tagline hidden sm:block text-[7px] tracking-[0.35em] uppercase mt-0.5">
                {settings.tagline || "Two Brands. One Expression."}
              </span>
            </Link>

            {/* =================================================
                RIGHT ACTIONS (Search, Account, Cart)
            ================================================= */}

            <div className="flex items-center justify-end gap-1 sm:gap-2 flex-1">

              {/* SEARCH */}
              <button
                type="button"
                onClick={() => setSearchOpen((current) => !current)}
                className="w-10 h-10 flex items-center justify-center text-neutral-300 hover:text-white transition rounded-full hover:bg-white/[0.05]"
                aria-label="Search across both brands"
                title="Search"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" strokeWidth="1.5" />
                  <path d="m20 20-4-4" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>

              <StorefrontThemeToggle />

              {/* ACCOUNT (Desktop) */}
              <Link
                href="/account"
                className={`hidden lg:flex w-10 h-10 items-center justify-center transition relative rounded-full hover:bg-white/[0.05] ${
                  isAccountActive() ? "text-white" : "text-neutral-300 hover:text-white"
                }`}
                aria-label="Account"
                title="Account"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <circle cx="12" cy="8" r="4" strokeWidth="1.5" />
                  <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" strokeWidth="1.5" strokeLinecap="round" />
                </svg>

                {account && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </Link>

              {/* CART */}
              <Link
                href="/cart"
                className="w-10 h-10 flex items-center justify-center text-neutral-300 hover:text-white transition relative rounded-full hover:bg-white/[0.05]"
                aria-label="Shopping bag"
                title="Cart"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M6 8h12l1 13H5L6 8Z" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeWidth="1.5" strokeLinecap="round" />
                </svg>

                {cartCount > 0 && (
                  <span
                    className="absolute top-1 right-0 min-w-[16px] h-4 px-1 rounded-full text-black text-[8px] font-bold flex items-center justify-center"
                    style={{ backgroundColor: "var(--store-accent)" }}
                  >
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </Link>

            </div>
          </div>

          {/* =====================================================
              TOP SEARCH PANEL (Accessible across mobile and desktop)
          ===================================================== */}

          {searchOpen && (
            <div className="verane-search-panel border-t py-3.5 animate-in slide-in-from-top-2 duration-200">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3 max-w-3xl mx-auto">
                <div className="relative flex-1">
                  <input
                    autoFocus
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search UTHY LUXURY and ALOMZIEE FOOTIES..."
                    className="w-full bg-neutral-950 border border-white/15 rounded-full pl-5 pr-10 py-2.5 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-amber-400/80 transition"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full text-[10px] font-bold uppercase tracking-[0.15em] text-black transition hover:opacity-90 shrink-0"
                  style={{ backgroundColor: "var(--store-accent, #c6a16a)" }}
                >
                  Search
                </button>
              </form>

              {/* LIVE SEARCH RESULTS DROPDOWN CONTAINER */}
              {search.trim() && (
                <div className="max-w-3xl mx-auto mt-3 bg-neutral-950 border border-white/10 rounded-2xl p-3 shadow-2xl">
                  {searching ? (
                    <div className="py-4 text-center text-xs text-amber-400/90 font-medium tracking-wider flex items-center justify-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                      Searching collection...
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="py-4 text-center text-xs text-neutral-400 font-medium">
                      No products found
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-[0.25em] text-neutral-500 flex items-center justify-between">
                        <span>Matching Products</span>
                        <span>{searchResults.length} {searchResults.length === 1 ? "result" : "results"}</span>
                      </div>

                      {searchResults.map((product) => {
                        const img = Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : null;

                        return (
                          <div
                            key={product.id}
                            onClick={() => handleSelectSearchResult(product.id)}
                            className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] transition cursor-pointer group"
                          >
                            <div className="w-12 h-12 rounded-lg bg-neutral-900 overflow-hidden shrink-0 border border-white/10">
                              {img ? (
                                <img
                                  src={img}
                                  alt={product.name || "Product"}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-lg">
                                  👔
                                </div>
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-amber-400 truncate">
                                {getBrandDisplayName(product.brand)}
                              </p>
                              <h4 className="text-xs font-semibold text-white truncate group-hover:text-amber-300 transition">
                                {product.name}
                              </h4>
                              {product.category && (
                                <span className="text-[8px] uppercase tracking-wider text-neutral-500">
                                  {product.category}
                                </span>
                              )}
                            </div>

                            <div className="text-right shrink-0">
                              <span className="text-xs font-bold text-white">
                                ₦{Number(product.price || 0).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={handleSearchSubmit}
                        className="w-full mt-2 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400 hover:text-amber-300 hover:bg-white/[0.04] rounded-lg transition text-center border-t border-white/5"
                      >
                        View all search results →
                      </button>
                    </div>
                  )}
                </div>
              )}

            </div>
          )}



        </div>
      </header>

      {menuOpen && typeof document !== "undefined" && createPortal(
        <>
          <button
            type="button"
            className="verane-mobile-drawer-backdrop"
            aria-label="Close navigation menu"
            onClick={closeMenu}
          />
          <div id="verane-mobile-menu" className="verane-mobile-drawer fixed left-0 right-0 top-[70px] sm:top-[76px] bottom-[68px] z-[60] lg:hidden border-t py-6 overflow-y-auto overscroll-contain shadow-2xl" role="region" aria-label="Mobile navigation">
              <div className="space-y-6 px-2">

                {/* DISCOVER */}
                <div>
                  <p className="px-3 text-[9px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-2">
                    DISCOVER
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    <Link
                      href="/about"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      About VÉRANE
                    </Link>
                  </nav>
                </div>

                {/* BRANDS */}
                <div>
                  <p className="px-3 text-[9px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-2">
                    BRANDS
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    <Link
                      href="/storefront/ALOMZIEE_FOOTIES"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition flex items-center justify-between"
                    >
                      <span>{settings.alomzieeName || "ALOMZIEE FOOTIES"}</span>
                      {true && (
                        <img src="/brand-logos/alomziee-footies.svg" alt="" className="brand-identity-logo h-6 w-6 object-contain" />
                      )}
                    </Link>

                    <Link
                      href="/storefront/UTHY_LUXURY"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition flex items-center justify-between"
                    >
                      <span>{settings.uthyName || "UTHY LUXURY"}</span>
                      {true && (
                        <img src="/brand-logos/uthy-luxury.svg" alt="" className="brand-identity-logo h-6 w-6 object-contain" />
                      )}
                    </Link>
                  </nav>
                </div>

                {/* CUSTOMER CARE */}
                <div>
                  <p className="px-3 text-[9px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-2">
                    CUSTOMER CARE
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    <Link
                      href="/contact"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      Contact
                    </Link>
                    <Link
                      href="/faq"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      FAQ
                    </Link>
                    <Link
                      href="/contact"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      Shipping & Delivery
                    </Link>
                    <Link
                      href="/returns"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      Returns Policy
                    </Link>
                  </nav>
                </div>

                {/* INFORMATION */}
                <div>
                  <p className="px-3 text-[9px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-2">
                    INFORMATION
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    <Link
                      href="/privacy-policy"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      href="/terms-and-conditions"
                      onClick={closeMenu}
                      className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                    >
                      Terms & Conditions
                    </Link>
                  </nav>
                </div>

                {/* ACCOUNT */}
                <div className="pt-2 border-t border-white/10">
                  <p className="px-3 text-[9px] font-bold uppercase tracking-[0.25em] text-amber-400 mb-2">
                    ACCOUNT
                  </p>
                  <nav className="flex flex-col gap-0.5">
                    {account ? (
                      <>
                        <Link
                          href="/account"
                          onClick={closeMenu}
                          className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                        >
                          My Account ({account.name || account.email})
                        </Link>
                        <Link
                          href="/orders"
                          onClick={closeMenu}
                          className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                        >
                          Order History
                        </Link>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="text-left px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-rose-400 hover:text-rose-300 hover:bg-white/[0.04] rounded-lg transition w-full"
                        >
                          Sign Out
                        </button>
                      </>
                    ) : (
                      <>
                        <Link
                          href="/login"
                          onClick={closeMenu}
                          className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                        >
                          Sign In
                        </Link>
                        <Link
                          href="/join"
                          onClick={closeMenu}
                          className="px-3 py-2.5 text-xs uppercase tracking-[0.18em] text-neutral-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition"
                        >
                          Create Account
                        </Link>
                      </>
                    )}
                  </nav>
                </div>

              </div>

              {/* DRAWER FOOTER */}
              <div className="mt-8 pt-4 px-3 border-t border-white/10 flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.3em]" style={{ color: "var(--store-accent)" }}>
                    {settings.siteName || "VÉRANE"}
                  </p>
                  <p className="mt-0.5 text-[8px] uppercase tracking-[0.2em] text-neutral-500">
                    {settings.tagline || "Two Brands. One Expression."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeMenu}
                  className="text-[9px] uppercase tracking-[0.2em] text-neutral-400 hover:text-white"
                >
                  Close
                </button>
              </div>

            </div>
        </>,
        document.body
      )}

      {/* =====================================================
          PERSISTENT MOBILE FIXED BOTTOM NAVIGATION BAR
      ===================================================== */}

      <nav
        className="verane-mobile-nav fixed bottom-0 left-0 right-0 z-50 backdrop-blur-xl border-t md:hidden px-1 py-1.5"
        aria-label="Mobile Bottom Navigation"
      >
        <div className="grid grid-cols-6 items-center justify-items-center max-w-md mx-auto">

          {/* 1. HOME */}
          <Link
            href="/"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition ${
              isHomeActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            <svg className="w-5 h-5 mb-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90">Home</span>
          </Link>

          {/* 2. SHOP */}
          <Link
            href="/catalog"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition ${
              isShopActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            <svg className="w-5 h-5 mb-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90">Shop</span>
          </Link>

          {/* 3. OUTFIT (✦ Outfit Builder) */}
          <Link
            href="/outfit-builder"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition ${
              isOutfitActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            <div className="relative mb-0.5">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="5" r="2.5" strokeWidth="1.5" />
                <path d="M8.5 21v-6.5L6 11l3-4 3 2 3-2 3 4-2.5 3.5V21" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 21h6" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <span className="absolute -top-1 -right-1.5 text-[8px] text-amber-400 leading-none">✦</span>
            </div>
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90">Outfit</span>
          </Link>

          {/* 4. ALOMZIEE */}
          <Link
            href="/storefront/ALOMZIEE_FOOTIES"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition ${
              isAlomzieeActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            {(settings.alomzieeLogo || "/brand-logos/alomziee-footies.svg") ? (
              <img
                src="/brand-logos/alomziee-footies.svg"
                alt="ALOMZIEE"
                className={`brand-identity-logo h-5 w-auto max-w-[40px] object-contain mb-0.5 ${
                  isAlomzieeActive() ? "brightness-125" : "opacity-75"
                }`}
              />
            ) : (
              <span className="text-[10px] font-black tracking-tighter mb-0.5 leading-none">AZ</span>
            )}
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90 truncate max-w-full">ALOMZIEE</span>
          </Link>

          {/* 5. UTHY */}
          <Link
            href="/storefront/UTHY_LUXURY"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition ${
              isUthyActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            {(settings.uthyLogo || "/brand-logos/uthy-luxury.svg") ? (
              <img
                src="/brand-logos/uthy-luxury.svg"
                alt="UTHY"
                className={`brand-identity-logo h-5 w-auto max-w-[40px] object-contain mb-0.5 ${
                  isUthyActive() ? "brightness-125" : "opacity-75"
                }`}
              />
            ) : (
              <span className="text-[10px] font-black tracking-tighter mb-0.5 leading-none">UX</span>
            )}
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90 truncate max-w-full">UTHY</span>
          </Link>

          {/* 6. ACCOUNT */}
          <Link
            href="/account"
            onClick={closeMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 w-full text-center transition relative ${
              isAccountActive() ? "text-[var(--vf-accent-strong)] bg-[var(--vf-accent)]/15 ring-1 ring-[var(--vf-accent)]/35 rounded-xl shadow-sm" : "text-neutral-400 hover:text-[var(--vf-text)] hover:bg-white/5 rounded-xl"
            }`}
          >
            <div className="relative mb-0.5">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="4" strokeWidth="1.5" />
                <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              {account && (
                <span className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
            </div>
            <span className="text-[8px] font-bold uppercase tracking-wider scale-90">Account</span>
          </Link>

        </div>
      </nav>
    </>
  );
}

export default function StorefrontHeader() {
  return (
    <Suspense fallback={<div className="h-[70px] bg-black/90 border-b border-white/10" />}>
      <StorefrontHeaderInner />
    </Suspense>
  );
}
