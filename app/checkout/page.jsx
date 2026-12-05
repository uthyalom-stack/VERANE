"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { NIGERIA_LOCATIONS, NIGERIAN_STATES } from "@/lib/nigeria-locations";

export default function CheckoutPage() {
  const router = useRouter();
  const [processing, setProcessing] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [discountNotice, setDiscountNotice] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [discountBusy, setDiscountBusy] = useState(false);
  const [cart, setCart] = useState({ items: [], total: 0 });
  const [loaded, setLoaded] = useState(false);

  // Customer session & saved addresses state
  const [customer, setCustomer] = useState(null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [addressMode, setAddressMode] = useState("saved");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [saveNewAddressToAccount, setSaveNewAddressToAccount] = useState(false);

  // Fulfillment method choice: "delivery" | "pickup"
  const [fulfillmentType, setFulfillmentType] = useState("delivery");

  // Delivery options, rate-fetching & courier selection
  const [deliveryOptions, setDeliveryOptions] = useState({
    countries: ["Nigeria", "International"],
    states: NIGERIAN_STATES,
    cities: [],
  });

  // Geoapify / Photon Address Autocomplete state
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [loadingAddressSearch, setLoadingAddressSearch] = useState(false);
  const [showAddressDropdown, setShowAddressDropdown] = useState(false);
  const [selectedAddressObj, setSelectedAddressObj] = useState(null);
  const [isAddressSelected, setIsAddressSelected] = useState(false);

  // Shipbubble Shipping Rates & Selected Courier
  const [shippingRates, setShippingRates] = useState({ couriers: [], requestToken: null });
  const [selectedCourier, setSelectedCourier] = useState(null);
  const [loadingRates, setLoadingRates] = useState(false);
  const [ratesError, setRatesError] = useState("");

  // Pickup information & selected pickup date
  const [pickupInfo, setPickupInfo] = useState(null);
  const [selectedPickupDate, setSelectedPickupDate] = useState("");
  const [loadingPickup, setLoadingPickup] = useState(false);
  const [pickupError, setPickupError] = useState("");

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    country: "Nigeria",
    state: "",
    city: "",
    zone: "",
    address: "",
  });

  const addressSearchAbortRef = useRef(null);
  const rateRequestAbortRef = useRef(null);
  const lastFetchedAddressSignatureRef = useRef("");
  const dropdownRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cart");
      if (saved) {
        const parsed = JSON.parse(saved);
        const items = Array.isArray(parsed.items) ? parsed.items : [];
        const total = items.reduce(
          (sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0),
          0
        );
        setCart({ items, total });
      }
    } catch (error) {
      console.error("Failed to load checkout cart:", error);
    } finally {
      setLoaded(true);
    }

    loadCustomerSessionAndAddresses();
  }, []);

  // Close address dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowAddressDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function loadCustomerSessionAndAddresses() {
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionData = await sessionRes.json();

      if (sessionData.authenticated && sessionData.user) {
        setCustomer(sessionData.user);

        const addrRes = await fetch("/api/account/addresses", { cache: "no-store" });
        const addrData = await addrRes.json();

        if (
          addrRes.ok &&
          addrData.success &&
          Array.isArray(addrData.addresses) &&
          addrData.addresses.length > 0
        ) {
          const addrs = addrData.addresses;
          setSavedAddresses(addrs);
          setAddressMode("saved");

          const defaultAddr = addrs.find((a) => a.isDefault) || addrs[0];
          setSelectedAddressId(defaultAddr.id);
          applySavedAddressToForm(defaultAddr, sessionData.user);
        } else {
          setAddressMode("manual");
          setForm((prev) => ({
            ...prev,
            firstName: sessionData.user.name?.split(" ")[0] || sessionData.user.name || "",
            lastName: sessionData.user.name?.split(" ").slice(1).join(" ") || "",
            email: sessionData.user.email || "",
          }));
        }
      }
    } catch (err) {
      console.error("Failed to load customer checkout session:", err);
    }
  }

  function applySavedAddressToForm(addr, cust) {
    if (!addr) return;

    const names = addr.fullName ? addr.fullName.split(" ") : [cust?.name || ""];
    const firstName = names[0] || "";
    const lastName = names.slice(1).join(" ") || "";

    const fullStreetAddress = addr.streetAddress || "";

    setForm({
      firstName,
      lastName,
      email: cust?.email || form.email || "",
      phone: addr.phone || "",
      country: addr.country || "Nigeria",
      state: addr.state || "",
      city: addr.city || "",
      zone: "",
      address: fullStreetAddress,
    });

    const fullFormatted = [fullStreetAddress, addr.city, addr.state, addr.country].filter(Boolean).join(", ");

    setIsAddressSelected(true);
    setSelectedAddressObj({
      formattedAddress: fullFormatted,
      addressLine1: fullStreetAddress,
      street: fullStreetAddress,
      city: addr.city,
      state: addr.state,
      country: addr.country,
      provider: "saved_account",
    });
  }

  function handleSelectSavedAddress(addrId) {
    setSelectedAddressId(addrId);
    const selected = savedAddresses.find((a) => a.id === addrId);
    if (selected) {
      applySavedAddressToForm(selected, customer);
    }
  }

  function handleSwitchToManual() {
    setAddressMode("manual");
    setIsAddressSelected(false);
    setSelectedAddressObj(null);
    setSelectedCourier(null);
    setShippingRates({ couriers: [], requestToken: null });
    setRatesError("");
    lastFetchedAddressSignatureRef.current = "";
    setForm((prev) => ({
      ...prev,
      firstName: customer?.name?.split(" ")[0] || prev.firstName,
      lastName: customer?.name?.split(" ").slice(1).join(" ") || prev.lastName,
      email: customer?.email || prev.email,
      address: "",
    }));
  }

  function handleSwitchToSaved() {
    setAddressMode("saved");
    if (savedAddresses.length > 0) {
      const activeAddr = savedAddresses.find((a) => a.id === selectedAddressId) || savedAddresses[0];
      applySavedAddressToForm(activeAddr, customer);
    }
  }

  useEffect(() => {
    if (form.country.toLowerCase() === "nigeria") {
      const states = NIGERIAN_STATES;
      const matchedStateKey = form.state
        ? NIGERIAN_STATES.find((s) => s.toLowerCase() === form.state.trim().toLowerCase())
        : null;
      const cities =
        matchedStateKey && NIGERIA_LOCATIONS[matchedStateKey]
          ? NIGERIA_LOCATIONS[matchedStateKey]
          : [];

      setDeliveryOptions((prev) => ({
        ...prev,
        states,
        cities,
      }));
    } else {
      setDeliveryOptions((prev) => ({
        ...prev,
        states: [],
        cities: [],
      }));
    }
  }, [form.country, form.state]);

  // Load Pickup details when customer switches to pickup or cart loads
  useEffect(() => {
    if (fulfillmentType === "pickup" && cart.items.length > 0) {
      loadPickupInfo();
    }
  }, [fulfillmentType, cart.items]);

  async function loadPickupInfo() {
    try {
      setLoadingPickup(true);
      setPickupError("");
      const res = await fetch("/api/checkout/pickup-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart.items }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPickupInfo(data);
        if (Array.isArray(data.availableDates) && data.availableDates.length > 0) {
          setSelectedPickupDate(data.availableDates[0].value);
        }
      } else {
        setPickupError(data.error || "Unable to load pickup details.");
      }
    } catch (err) {
      console.error("Fetch pickup info error:", err);
      setPickupError("Failed to load pickup information.");
    } finally {
      setLoadingPickup(false);
    }
  }

  // Handle Street Address Typing -> Geoapify/Lokate Autocomplete Search (NO Shipbubble calls!)
  function handleStreetAddressChange(e) {
    const value = e.target.value;

    setForm((prev) => ({ ...prev, address: value }));

    // Invalidate selected address and courier choices upon manual address modification
    setIsAddressSelected(false);
    setSelectedAddressObj(null);
    setSelectedCourier(null);
    setShippingRates({ couriers: [], requestToken: null });
    setRatesError("");
    lastFetchedAddressSignatureRef.current = "";

    // Start searching after a short, meaningful prefix.
    if (!value || value.trim().length < 3) {
      setAddressSuggestions([]);
      setShowAddressDropdown(false);
      setLoadingAddressSearch(false);
      return;
    }

    if (addressSearchAbortRef.current) {
      addressSearchAbortRef.current.abort();
    }

    const controller = new AbortController();
    addressSearchAbortRef.current = controller;

    setLoadingAddressSearch(true);

    // A short debounce keeps the search responsive without querying on every keystroke.
    const timeoutId = setTimeout(async () => {
      try {
        const query = encodeURIComponent(value.trim());
        const res = await fetch(`/api/address-search?q=${query}`, {
          signal: controller.signal,
        });

        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.results)) {
          setAddressSuggestions(data.results);
          setShowAddressDropdown(data.results.length > 0);
        } else {
          setAddressSuggestions([]);
          setShowAddressDropdown(false);
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Address search error:", err);
          setAddressSuggestions([]);
          setShowAddressDropdown(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingAddressSearch(false);
        }
      }
    }, 275);

    return () => clearTimeout(timeoutId);
  }

  // Handle explicitly selecting an address suggestion from the autocomplete dropdown
  function handleSelectAddressSuggestion(suggestion) {
    if (!suggestion) return;

    // PRESERVE COMPLETE STRUCTURED ADDRESS: Formatted address contains house number, building, street, district!
    const completeAddressStr = suggestion.addressLine1 || suggestion.street || suggestion.formattedAddress || "";

    let matchedState = suggestion.state || form.state || "";
    if (form.country.toLowerCase() === "nigeria" && suggestion.state) {
      const foundState = NIGERIAN_STATES.find(
        (s) => s.toLowerCase() === suggestion.state.trim().toLowerCase()
      );
      if (foundState) matchedState = foundState;
    }

    let matchedCity = suggestion.city || suggestion.district || form.city || "";
    if (form.country.toLowerCase() === "nigeria" && matchedState && NIGERIA_LOCATIONS[matchedState]) {
      const foundCity = NIGERIA_LOCATIONS[matchedState].find(
        (c) => c.toLowerCase() === (suggestion.city || suggestion.district || "").trim().toLowerCase()
      );
      if (foundCity) matchedCity = foundCity;
    }

    setForm((prev) => ({
      ...prev,
      address: completeAddressStr,
      state: matchedState || prev.state,
      city: matchedCity || prev.city,
      zone: suggestion.district || prev.zone,
      country: suggestion.country || prev.country || "Nigeria",
    }));

    setSelectedAddressObj(suggestion);
    setIsAddressSelected(true);
    setShowAddressDropdown(false);
    setAddressSuggestions([]);
  }

  function handleUseManualAddress() {
    const address = String(form.address || "").trim();
    const city = String(form.city || "").trim();
    const state = String(form.state || "").trim();
    if (address.length < 5 || !city || !state) {
      setRatesError("Enter a street address, city and state before requesting delivery prices.");
      return;
    }

    const manualAddress = {
      id: "manual-address",
      provider: "manual",
      formattedAddress: [address, form.zone, city, state, form.country].filter(Boolean).join(", "),
      addressLine1: address,
      city,
      state,
      country: form.country || "Nigeria",
    };
    setSelectedAddressObj(manualAddress);
    setIsAddressSelected(true);
    setShowAddressDropdown(false);
    setAddressSuggestions([]);
    setSelectedCourier(null);
    setShippingRates({ couriers: [], requestToken: null });
    setRatesError("");
    lastFetchedAddressSignatureRef.current = "";
  }

  function handleClearAddressSelection() {
    setIsAddressSelected(false);
    setSelectedAddressObj(null);
    setSelectedCourier(null);
    setShippingRates({ couriers: [], requestToken: null });
    setRatesError("");
    lastFetchedAddressSignatureRef.current = "";
  }

  // Address signature for deduplication and effect lifecycle management
  const currentAddressSignature = useMemo(() => {
    if (!isAddressSelected || fulfillmentType !== "delivery") return "";
    return `${form.firstName}|${form.email}|${form.phone}|${form.address}|${form.city}|${form.state}|${form.country}|${cart.items.length}`;
  }, [
    isAddressSelected,
    fulfillmentType,
    form.firstName,
    form.email,
    form.phone,
    form.address,
    form.city,
    form.state,
    form.country,
    cart.items.length,
  ]);

  // Fetch Shipbubble courier rates ONLY AFTER explicit address selection!
  useEffect(() => {
    if (fulfillmentType !== "delivery" || !isAddressSelected) {
      setShippingRates({ couriers: [], requestToken: null });
      setSelectedCourier(null);
      setLoadingRates(false);
      lastFetchedAddressSignatureRef.current = "";
      return;
    }

    const isContactReady =
      cart.items.length > 0 &&
      form.firstName &&
      form.email &&
      form.phone &&
      form.state &&
      form.city &&
      form.address;

    if (!isContactReady) {
      setLoadingRates(false);
      return;
    }

    // Deduplication check: Do not re-fetch if address signature has not changed
    if (currentAddressSignature && lastFetchedAddressSignatureRef.current === currentAddressSignature) {
      return;
    }

    if (rateRequestAbortRef.current) {
      rateRequestAbortRef.current.abort();
    }

    const controller = new AbortController();
    rateRequestAbortRef.current = controller;

    lastFetchedAddressSignatureRef.current = currentAddressSignature;
    fetchShippingRates(controller.signal);

    return () => {
      controller.abort();
    };
  }, [
    currentAddressSignature,
    fulfillmentType,
    isAddressSelected,
    cart.items.length,
    form.firstName,
    form.lastName,
    form.email,
    form.phone,
    form.country,
    form.state,
    form.city,
    form.address,
  ]);

  async function fetchShippingRates(signal) {
    try {
      setLoadingRates(true);
      setRatesError("");

      const completeReceiverAddressStr = selectedAddressObj?.addressLine1 || form.address;

      const res = await fetch("/api/checkout/get-shipping-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          items: cart.items,
          receiverAddress: {
            name: `${form.firstName} ${form.lastName}`.trim(),
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email,
            phone: form.phone,
            country: form.country || "Nigeria",
            state: form.state,
            city: form.city,
            zone: form.zone,
            address: completeReceiverAddressStr,
            streetAddress: completeReceiverAddressStr,
          },
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.couriers) && data.couriers.length > 0) {
        setShippingRates({
          couriers: data.couriers,
          requestToken: data.requestToken,
        });
        setSelectedCourier(data.couriers[0]);
      } else {
        setShippingRates({ couriers: [], requestToken: null });
        setSelectedCourier(null);
        setRatesError(data.error || "No available shipping options found for this destination.");
      }
    } catch (err) {
      if (err.name === "AbortError") {
        return;
      }
      console.error("Fetch shipping rates client error:", err);
      setRatesError("Unable to retrieve delivery options right now. Please check address details or try again.");
    } finally {
      if (!signal || !signal.aborted) {
        setLoadingRates(false);
      }
    }
  }

  const updateField = (event) => {
    const { name, value } = event.target;

    setForm((previous) => {
      const next = { ...previous, [name]: value };

      if (name === "state") {
        next.city = "";
      }
      if (name === "country") {
        next.state = "";
        next.city = "";
      }

      return next;
    });

    // Modifying state/city directly invalidates selected courier quote
    if (name === "state" || name === "city" || name === "country") {
      setSelectedCourier(null);
      setShippingRates({ couriers: [], requestToken: null });
      lastFetchedAddressSignatureRef.current = "";
    }
  };

  const getImages = (images) => {
    if (!images) return [];
    try {
      const parsed = typeof images === "string" ? JSON.parse(images) : images;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      if (typeof images === "string") {
        return images.split(",").map((s) => s.trim()).filter(Boolean);
      }
      return [];
    }
  };

  const currentShippingFee =
    fulfillmentType === "delivery" && selectedCourier
      ? Number(selectedCourier.rate_card_amount ?? selectedCourier.total ?? 0)
      : 0;

  const discountAmount = Number(appliedDiscount?.amount || 0);
  const grandTotal = Math.max(0, cart.total - discountAmount) + currentShippingFee;

  async function applyDiscountCode() {
    if (!discountCode.trim()) { setDiscountNotice("Enter a discount code first."); setAppliedDiscount(null); return; }
    setDiscountBusy(true);
    setDiscountNotice("");
    try {
      const response = await fetch("/api/checkout/discount", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart.items, discountCode: discountCode.trim().toUpperCase() }) });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "This code could not be applied.");
      setAppliedDiscount(data.discount);
      setDiscountNotice("Discount applied. The amount will be rechecked securely before payment.");
    } catch (error) { setAppliedDiscount(null); setDiscountNotice(error.message || "Unable to apply discount."); }
    finally { setDiscountBusy(false); }
  }

  const placeOrder = async () => {
    if (!form.firstName || !form.email || !form.phone) {
      alert("Please fill in required contact information (First Name, Email, Phone).");
      return;
    }

    if (fulfillmentType === "delivery") {
      if (!isAddressSelected || !form.address || !form.state || !form.city) {
        alert("Please confirm your delivery address before proceeding.");
        return;
      }
      if (!selectedCourier) {
        alert("Please select a courier shipping option before proceeding.");
        return;
      }
    } else {
      if (pickupInfo && !pickupInfo.available) {
        alert(pickupInfo.error || "Pickup is not available for this cart.");
        return;
      }
      if (!selectedPickupDate) {
        alert("Please select a requested pickup date.");
        return;
      }
    }

    try {
      setProcessing(true);

      if (fulfillmentType === "delivery" && addressMode === "manual" && customer && saveNewAddressToAccount) {
        try {
          await fetch("/api/account/addresses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fullName: `${form.firstName} ${form.lastName}`.trim(),
              phone: form.phone,
              country: form.country,
              state: form.state,
              city: form.city,
              streetAddress: form.address,
              isDefault: false,
            }),
          });
        } catch (addrErr) {
          console.error("Failed to auto-save address to account:", addrErr);
        }
      }

      const completeReceiverAddressStr = selectedAddressObj?.formattedAddress || form.address;

      const response = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.items,
          subtotal: cart.total,
          shippingFee: currentShippingFee,
          total: grandTotal,
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          phone: form.phone,
          country: form.country || "Nigeria",
          state: form.state || "Lagos",
          city: form.city || "Ikeja",
          zone: form.zone || "",
          address: completeReceiverAddressStr || "Customer Atelier Pickup",
          fulfillmentType,
          selectedCourier: fulfillmentType === "delivery" ? selectedCourier : null,
          requestedPickupDate: fulfillmentType === "pickup" ? selectedPickupDate : null,
          discountCode: discountCode.trim().toUpperCase(),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.authorizationUrl) {
        throw new Error(data.error || "Failed to initialize Paystack checkout.");
      }

      localStorage.removeItem("cart");
      window.location.href = data.authorizationUrl;
    } catch (error) {
      console.error("Paystack initialization error:", error);
      alert(error.message);
      setProcessing(false);
    }
  };

  if (!loaded) {
    return (
      <main className="min-h-screen bg-[#070707] text-white flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-amber-400" />
          <p className="mt-4 text-xs font-bold uppercase tracking-luxury text-amber-400">
            Initializing Secure Checkout...
          </p>
        </div>
      </main>
    );
  }

  if (cart.items.length === 0) {
    return (
      <main className="min-h-screen bg-[#070707] text-[#f5f5f5]">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-28 text-center">
          <p className="text-[10px] font-bold uppercase tracking-couture text-amber-400 mb-3">
            VÉRANE CHECKOUT
          </p>
          <h1 className="text-4xl sm:text-6xl font-editorial font-light text-white">Your Bag is Empty</h1>
          <p className="text-neutral-400 font-light mt-4">Please add pieces to your bag before proceeding to checkout.</p>
          <Link
            href="/catalog"
            className="inline-flex mt-8 bg-amber-400 text-black px-8 py-3.5 rounded-full text-xs font-bold uppercase tracking-luxury hover:bg-amber-300 transition shadow-lg shadow-amber-400/10"
          >
            Explore Catalog
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#070707] text-[#f5f5f5] pb-24">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-20">
        <div className="mb-10 border-b border-white/[0.08] pb-6">
          <Link
            href="/cart"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-luxury text-neutral-400 hover:text-white transition mb-4"
          >
            <span>←</span> Back to Shopping Bag
          </Link>
          <p className="text-[10px] font-bold uppercase tracking-couture text-amber-400">
            SECURE ATELIER CHECKOUT
          </p>
          <h1 className="text-4xl sm:text-6xl font-editorial font-light tracking-tight text-white mt-1">
            Order & Shipping Details
          </h1>
        </div>

        <div className="grid lg:grid-cols-[1fr_420px] gap-10 lg:gap-14">
          <section className="space-y-8">

            {/* FULFILLMENT METHOD CHOICE (DELIVERY VS PICKUP) */}
            <div className="rounded-3xl border border-amber-400/30 bg-neutral-950/90 p-6 sm:p-8 space-y-4 backdrop-blur-md shadow-2xl">
              <p className="text-[10px] font-bold uppercase tracking-couture text-amber-400">
                1. FULFILLMENT METHOD
              </p>
              <h2 className="text-xl sm:text-2xl font-editorial font-light text-white">
                How would you like to receive your order?
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {/* DELIVERY CHOICE */}
                <div
                  onClick={() => {
                    setFulfillmentType("delivery");
                  }}
                  className={`p-5 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
                    fulfillmentType === "delivery"
                      ? "border-amber-400 bg-amber-400/10 text-white shadow-lg shadow-amber-400/5"
                      : "border-white/10 bg-neutral-900/60 text-neutral-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold tracking-tight text-white">
                      🚚 Delivery
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        fulfillmentType === "delivery"
                          ? "border-amber-400 bg-amber-400"
                          : "border-neutral-600"
                      }`}
                    >
                      {fulfillmentType === "delivery" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-black" />
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed font-light">
                    Deliver the order directly to my physical address via express courier.
                  </p>
                </div>

                {/* PICKUP CHOICE */}
                <div
                  onClick={() => {
                    setFulfillmentType("pickup");
                  }}
                  className={`p-5 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
                    fulfillmentType === "pickup"
                      ? "border-amber-400 bg-amber-400/10 text-white shadow-lg shadow-amber-400/5"
                      : "border-white/10 bg-neutral-900/60 text-neutral-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold tracking-tight text-white">
                      🏛️ Customer Pickup
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        fulfillmentType === "pickup"
                          ? "border-amber-400 bg-amber-400"
                          : "border-neutral-600"
                      }`}
                    >
                      {fulfillmentType === "pickup" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-black" />
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed font-light">
                    Pick up the order from the designated VÉRANE atelier location (Free: ₦0).
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-neutral-950/70 p-6 sm:p-8 space-y-8 backdrop-blur-md">
              {/* SAVED ADDRESS SELECTOR FOR DELIVERY MODE */}
              {fulfillmentType === "delivery" && customer && savedAddresses.length > 0 && (
                <div className="p-6 rounded-2xl bg-black/60 border border-amber-400/30 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <div>
                      <p className="text-[9px] font-bold text-amber-400 uppercase tracking-couture">
                        SAVED ATELIER ADDRESSES
                      </p>
                      <h2 className="text-sm font-semibold text-white mt-0.5">
                        Select destination from your account
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSwitchToSaved}
                        className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-luxury transition ${
                          addressMode === "saved"
                            ? "bg-amber-400 text-black shadow-md"
                            : "bg-neutral-900 text-neutral-400 hover:text-white"
                        }`}
                      >
                        Saved
                      </button>
                      <button
                        type="button"
                        onClick={handleSwitchToManual}
                        className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-luxury transition ${
                          addressMode === "manual"
                            ? "bg-amber-400 text-black shadow-md"
                            : "bg-neutral-900 text-neutral-400 hover:text-white"
                        }`}
                      >
                        New Address
                      </button>
                    </div>
                  </div>

                  {addressMode === "saved" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3">
                        {savedAddresses.map((addr) => {
                          const isSelected = addr.id === selectedAddressId;
                          return (
                            <div
                              key={addr.id}
                              onClick={() => handleSelectSavedAddress(addr.id)}
                              className={`p-4 rounded-xl border cursor-pointer transition ${
                                isSelected
                                  ? "border-amber-400 bg-amber-400/10 text-white"
                                  : "border-white/10 bg-neutral-900/60 text-neutral-300 hover:border-white/20"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold">{addr.fullName}</span>
                                {addr.isDefault && (
                                  <span className="text-[8px] font-black uppercase tracking-luxury bg-amber-400 text-black px-2 py-0.5 rounded-full">
                                    DEFAULT
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-400 mt-1">{addr.phone}</p>
                              <p className="text-xs text-neutral-300 mt-1.5 font-light">
                                {addr.streetAddress}, {addr.city}, {addr.state}, {addr.country}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CONTACT DETAILS */}
              <div>
                <p className="text-[10px] text-amber-400 uppercase tracking-couture font-bold mb-4">
                  2. CONTACT INFORMATION
                </p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <input
                    name="firstName"
                    value={form.firstName}
                    onChange={updateField}
                    placeholder="First Name *"
                    required
                    className="rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white placeholder:text-neutral-600 outline-none transition focus:border-amber-400/50"
                  />
                  <input
                    name="lastName"
                    value={form.lastName}
                    onChange={updateField}
                    placeholder="Last Name"
                    className="rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white placeholder:text-neutral-600 outline-none transition focus:border-amber-400/50"
                  />
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={updateField}
                    placeholder="Email Address *"
                    required
                    className="rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white placeholder:text-neutral-600 outline-none transition focus:border-amber-400/50"
                  />
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={updateField}
                    placeholder="Phone Number *"
                    required
                    className="rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white placeholder:text-neutral-600 outline-none transition focus:border-amber-400/50"
                  />
                </div>
              </div>

              {/* MODE A: DELIVERY DESTINATION & SHIPBUBBLE COURIERS */}
              {fulfillmentType === "delivery" && (
                <div className="space-y-8 border-t border-white/10 pt-8">
                  <div>
                    <p className="text-[10px] text-amber-400 uppercase tracking-couture font-bold mb-4">
                      3. DELIVERY DESTINATION
                    </p>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-[10px] uppercase tracking-luxury text-neutral-400 mb-1.5">
                          Country *
                        </label>
                        <select
                          name="country"
                          value={form.country}
                          onChange={updateField}
                          className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none focus:border-amber-400/50"
                        >
                          {deliveryOptions.countries.map((c) => (
                            <option key={c} value={c} className="bg-neutral-900">
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] uppercase tracking-luxury text-neutral-400 mb-1.5">
                            State / Region *
                          </label>
                          {deliveryOptions.states.length > 0 ? (
                            <select
                              name="state"
                              value={form.state}
                              onChange={updateField}
                              className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none focus:border-amber-400/50"
                            >
                              <option value="">Select State</option>
                              {deliveryOptions.states.map((s) => (
                                <option key={s} value={s} className="bg-neutral-900">
                                  {s}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              name="state"
                              value={form.state}
                              onChange={updateField}
                              placeholder="State / Region *"
                              className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-amber-400/50"
                            />
                          )}
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase tracking-luxury text-neutral-400 mb-1.5">
                            City / LGA *
                          </label>
                          {deliveryOptions.cities.length > 0 ? (
                            <select
                              name="city"
                              value={form.city}
                              onChange={updateField}
                              className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none focus:border-amber-400/50"
                            >
                              <option value="">Select City / LGA</option>
                              {deliveryOptions.cities.map((c) => (
                                <option key={c} value={c} className="bg-neutral-900">
                                  {c}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              name="city"
                              value={form.city}
                              onChange={updateField}
                              placeholder="City / LGA *"
                              className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-amber-400/50"
                            />
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-luxury text-neutral-400 mb-1.5">
                          Zone / Neighborhood (Optional)
                        </label>
                        <input
                          name="zone"
                          value={form.zone}
                          onChange={updateField}
                          placeholder="e.g. Lekki Phase 1, Victoria Island..."
                          className="w-full rounded-full border border-white/10 bg-neutral-900/90 px-5 py-3.5 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-amber-400/50"
                        />
                      </div>

                      {/* GEOAPIFY / PHOTON ADDRESS AUTOCOMPLETE INPUT */}
                      <div className="relative" ref={dropdownRef}>
                        <label className="block text-[10px] uppercase tracking-luxury text-neutral-400 mb-1.5">
                          Street Address *
                        </label>
                        <textarea
                          name="address"
                          value={form.address}
                          onChange={handleStreetAddressChange}
                          onFocus={() => {
                            if (addressSuggestions.length > 0 && !isAddressSelected) {
                              setShowAddressDropdown(true);
                            }
                          }}
                          rows={2}
                          placeholder="Type house number and street name (e.g. 12 Admiralty Way, Lekki)..."
                          className={`w-full rounded-2xl border bg-neutral-900/90 p-4 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-amber-400/50 resize-none transition ${
                            isAddressSelected ? "border-emerald-500/50 bg-emerald-950/10" : "border-white/10"
                          }`}
                        />

                        {/* STATUS INDICATORS FOR ADDRESS SEARCH */}
                        {loadingAddressSearch && (
                          <div className="mt-2 flex items-center gap-2 text-xs text-amber-400 font-medium">
                            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/10 border-t-amber-400" />
                            <span>Searching addresses...</span>
                          </div>
                        )}

                        {/* AUTOCOMPLETE SUGGESTIONS DROPDOWN */}
                        {showAddressDropdown && addressSuggestions.length > 0 && (
                          <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-amber-400/40 bg-neutral-900/95 p-2 shadow-2xl backdrop-blur-xl max-h-60 overflow-y-auto">
                            <div className="px-3 py-1.5 text-[9px] font-bold uppercase tracking-couture text-amber-400 border-b border-white/10 mb-1 flex items-center justify-between">
                              <span>Select Address Suggestion</span>
                              <span className="text-[8px] text-neutral-500 font-normal">Address suggestions</span>
                            </div>
                            {addressSuggestions.map((suggestion) => (
                              <div
                                key={suggestion.id}
                                onClick={() => handleSelectAddressSuggestion(suggestion)}
                                className="p-3 rounded-xl hover:bg-amber-400/10 text-neutral-200 hover:text-white cursor-pointer transition flex flex-col border-b border-white/5 last:border-0"
                              >
                                <span className="text-xs font-semibold text-white">
                                  {suggestion.addressLine1 || suggestion.formattedAddress}
                                </span>
                                <span className="text-[10px] text-neutral-400 mt-0.5">
                                  {suggestion.formattedAddress}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* SELECTION BADGE OR HINT */}
                        {isAddressSelected ? (
                          <div className="mt-2 flex items-center justify-between p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                              <span className="font-semibold">Address selected — checking delivery</span>
                            </div>
                            <button
                              type="button"
                              onClick={handleClearAddressSelection}
                              className="text-[10px] uppercase tracking-luxury text-neutral-400 hover:text-amber-400 underline"
                            >
                              Change
                            </button>
                          </div>
                        ) : (
                          !loadingAddressSearch && (
                            <p className="mt-2 text-[11px] text-amber-400/80 font-light italic">
                              💡 Type to search, or enter the full address manually and confirm it below.
                            </p>
                          )
                        )}
                        {!isAddressSelected && !loadingAddressSearch && form.address.trim().length >= 5 && (
                          <button
                            type="button"
                            onClick={handleUseManualAddress}
                            disabled={!form.city.trim() || !form.state.trim()}
                            className="mt-3 rounded-full border border-amber-400/40 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-amber-300 transition hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Use this address
                          </button>
                        )}
                      </div>

                      {customer && addressMode === "manual" && (
                        <div className="flex items-center gap-2 pt-2">
                          <input
                            type="checkbox"
                            id="saveNewAddressToAccountCheck"
                            checked={saveNewAddressToAccount}
                            onChange={(e) => setSaveNewAddressToAccount(e.target.checked)}
                            className="accent-amber-400"
                          />
                          <label htmlFor="saveNewAddressToAccountCheck" className="text-xs text-neutral-300">
                            Save this address to my account for future orders
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* COURIER RATE SELECTION SECTION */}
                  <div className="border-t border-white/10 pt-6 space-y-4">
                    <p className="text-[10px] text-amber-400 uppercase tracking-couture font-bold">
                      4. SELECT COURIER & EXPRESS SERVICE
                    </p>

                    {/* Shipbubble Rate Calculation Loading State */}
                    {loadingRates && (
                      <div className="p-5 rounded-2xl bg-neutral-900/80 border border-white/10 flex items-center gap-3">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/10 border-t-amber-400 shrink-0" />
                        <span className="text-xs font-semibold text-neutral-300">
                          Finding available couriers...
                        </span>
                      </div>
                    )}

                    {!loadingRates && ratesError && (
                      <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 text-xs font-bold">
                        {ratesError}
                      </div>
                    )}

                    {!loadingRates && shippingRates.couriers.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-xs text-neutral-400 font-light">
                          Select your preferred courier service for delivery:
                        </p>
                        <div className="grid grid-cols-1 gap-3">
                          {shippingRates.couriers.map((courier) => {
                            const isSelected =
                              selectedCourier?.courier_id === courier.courier_id &&
                              selectedCourier?.service_code === courier.service_code;
                            const amount = Number(courier.rate_card_amount ?? courier.total ?? 0);

                            return (
                              <div
                                key={`${courier.courier_id}-${courier.service_code}`}
                                onClick={() => setSelectedCourier(courier)}
                                className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between gap-4 ${
                                  isSelected
                                    ? "border-amber-400 bg-amber-400/10 text-white shadow-md shadow-amber-400/5"
                                    : "border-white/10 bg-neutral-900/60 text-neutral-300 hover:border-white/20"
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                      isSelected ? "border-amber-400 bg-amber-400" : "border-neutral-600"
                                    }`}
                                  >
                                    {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-black" />}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-white truncate">
                                      {courier.courier_name} — {courier.service_type || courier.service_code}
                                    </p>
                                    <p className="text-[10px] text-neutral-400 mt-0.5">
                                      Estimated delivery: {courier.eta_days || "1-3 Days"}
                                    </p>
                                  </div>
                                </div>

                                <span className="text-xs font-black text-amber-400 shrink-0">
                                  ₦{amount.toLocaleString()}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!loadingRates &&
                      shippingRates.couriers.length === 0 &&
                      !ratesError &&
                      !isAddressSelected && (
                        <div className="p-4 rounded-xl border border-white/10 bg-neutral-900/40 text-neutral-400 text-xs font-light italic">
                          Select your delivery address from suggestions above to view available express couriers.
                        </div>
                      )}
                  </div>
                </div>
              )}

              {/* MODE B: CUSTOMER PICKUP LOCATION & SCHEDULE */}
              {fulfillmentType === "pickup" && (
                <div className="space-y-6 border-t border-white/10 pt-8">
                  <p className="text-[10px] text-amber-400 uppercase tracking-couture font-bold">
                    3. PICKUP LOCATION & SCHEDULE
                  </p>

                  {loadingPickup && (
                    <div className="p-5 rounded-2xl bg-neutral-900/80 border border-white/10 flex items-center gap-3">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/10 border-t-amber-400 shrink-0" />
                      <span className="text-xs font-semibold text-neutral-300">
                        Loading atelier pickup details...
                      </span>
                    </div>
                  )}

                  {!loadingPickup && pickupError && (
                    <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 text-xs font-bold">
                      {pickupError}
                    </div>
                  )}

                  {!loadingPickup && pickupInfo && (
                    <div className="space-y-6">
                      {/* LOCATION DETAILS CARD */}
                      <div className="p-6 rounded-2xl border border-amber-400/30 bg-black/60 space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-luxury text-amber-400">
                            {pickupInfo.pickupLocationName || `${pickupInfo.pickupBrandDisplayName} ATELIER`}
                          </span>
                          <span className="text-[9px] font-black uppercase tracking-luxury bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                            FREE PICKUP: ₦0
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-y border-white/10 py-3">
                          <div>
                            <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Pickup Address</p>
                            <p className="text-xs text-neutral-200 leading-relaxed font-light">
                              {pickupInfo.pickupAddress}
                            </p>
                          </div>

                          <div>
                            <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Pickup Contact</p>
                            <p className="text-xs text-neutral-200 font-medium">
                              {pickupInfo.pickupContactName}
                            </p>
                            <p className="text-[11px] text-neutral-400">
                              {pickupInfo.pickupContactPhone}
                            </p>
                          </div>
                        </div>

                        <div>
                          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-0.5">Pickup Timeframe</p>
                          <p className="text-xs text-amber-400 font-semibold">
                            {pickupInfo.pickupTimeframe}
                          </p>
                        </div>

                        {pickupInfo.pickupInstructions && (
                          <div className="pt-2 border-t border-white/10">
                            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                              Instructions & Collection Policy
                            </p>
                            <p className="text-xs text-neutral-400 leading-relaxed font-light">
                              {pickupInfo.pickupInstructions}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* DATE SELECTION */}
                      {Array.isArray(pickupInfo.availableDates) && pickupInfo.availableDates.length > 0 && (
                        <div className="space-y-3">
                          <label className="block text-[10px] uppercase tracking-luxury text-neutral-400">
                            Select Requested Pickup Date *
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {pickupInfo.availableDates.map((d) => {
                              const isSelected = selectedPickupDate === d.value;
                              return (
                                <div
                                  key={d.value}
                                  onClick={() => setSelectedPickupDate(d.value)}
                                  className={`p-4 rounded-xl border cursor-pointer transition flex items-center justify-between ${
                                    isSelected
                                      ? "border-amber-400 bg-amber-400/10 text-white shadow-md shadow-amber-400/5"
                                      : "border-white/10 bg-neutral-900/60 text-neutral-300 hover:border-white/20"
                                  }`}
                                >
                                  <span className="text-xs font-bold">{d.label}</span>
                                  <span
                                    className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                      isSelected ? "border-amber-400 bg-amber-400" : "border-neutral-600"
                                    }`}
                                  >
                                    {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-black" />}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* ORDER SUMMARY */}
          <aside className="lg:sticky lg:top-8 h-fit">
            <div className="rounded-3xl border border-white/10 bg-neutral-950/80 p-6 sm:p-8 backdrop-blur-md">
              <p className="text-[10px] font-bold uppercase tracking-couture text-amber-400 mb-6">
                CHECKOUT SUMMARY
              </p>

              <div className="space-y-4">
                {cart.items.map((item, index) => {
                  const images = getImages(item.images);
                  const image = images.length > 0 ? images[0] : null;
                  const quantity = Number(item.qty || 0);
                  const price = Number(item.price || 0);
                  const customOptions = item.selectedOptions && typeof item.selectedOptions === "object"
                    ? Object.entries(item.selectedOptions).map(([name, value]) => `${name}: ${value}`).join(" / ")
                    : "";
                  const variation = [item.selectedColor, item.selectedSize, customOptions].filter(Boolean).join(" / ");

                  return (
                    <div
                      key={item.cartItemKey || `${item.id}-${index}`}
                      className="flex gap-4 border-b border-white/[0.05] pb-4 last:border-0"
                    >
                      <div className="w-14 h-18 rounded-lg overflow-hidden bg-neutral-900 shrink-0 border border-white/5">
                        {image ? (
                          <img src={image} alt={item.name || "Product"} className="w-full h-full object-cover" />
                        ) : null}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <p className="text-xs font-medium text-white truncate">{item.name}</p>
                          {variation && <p className="text-[10px] text-neutral-400 mt-0.5">{variation}</p>}
                        </div>
                        <div className="flex justify-between items-baseline mt-2">
                          <span className="text-[10px] text-neutral-500">Qty: {quantity}</span>
                          <span className="text-xs font-bold text-white">
                            ₦{(price * quantity).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* DISCOUNT CODE */}
              <div className="mt-6 border-t border-white/10 pt-5">
                <label htmlFor="checkout-discount-code" className="mb-2 block text-[10px] font-bold uppercase tracking-wider text-neutral-400">Discount code</label>
                <div className="flex gap-2">
                  <input id="checkout-discount-code" value={discountCode} onChange={(event) => { setDiscountCode(event.target.value.toUpperCase()); setDiscountNotice(""); setAppliedDiscount(null); }} placeholder="Enter code" autoComplete="off" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black px-3 py-3 text-xs text-white outline-none focus:border-amber-400/50" />
                  <button type="button" onClick={applyDiscountCode} disabled={discountBusy} className="rounded-xl border border-amber-400/30 px-4 text-[10px] font-bold uppercase text-amber-300 disabled:opacity-50">{discountBusy ? "Checking…" : "Apply"}</button>
                </div>
                {discountNotice && <p className="mt-2 text-[10px] leading-5 text-neutral-400">{discountNotice}</p>}
                <p className="mt-2 text-[10px] leading-5 text-neutral-500">Brand codes apply only to that brand. Collaboration codes apply only to collaboration products. Final eligibility and discount amount are verified securely at checkout.</p>
              </div>
              {/* FINANCIAL BREAKDOWN */}
              <div className="border-t border-white/10 mt-6 pt-5 space-y-3 text-sm font-light">
                {appliedDiscount && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Discount ({appliedDiscount.code})</span>
                    <span>−₦{discountAmount.toLocaleString("en-NG")}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-300">
                  <span>Bag Subtotal</span>
                  <span className="font-semibold text-white">₦{cart.total.toLocaleString()}</span>
                </div>

                <div className="flex justify-between text-neutral-300">
                  <span>Logistics / Shipping</span>
                  <span className="font-bold text-amber-400">
                    {fulfillmentType === "pickup"
                      ? "Free Pickup (₦0)"
                      : currentShippingFee > 0
                      ? `₦${currentShippingFee.toLocaleString()}`
                      : "Calculated at address selection"}
                  </span>
                </div>

                <div className="border-t border-white/10 pt-4 flex justify-between items-baseline">
                  <span className="font-editorial text-lg text-white">Grand Total</span>
                  <span className="text-2xl font-bold text-amber-400">
                    ₦{grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={placeOrder}
                disabled={processing}
                className="mt-8 w-full bg-amber-400 text-black py-4 rounded-full text-xs font-bold uppercase tracking-luxury hover:bg-amber-300 transition shadow-xl shadow-amber-400/10 disabled:opacity-50"
              >
                {processing ? "Processing Order..." : "Proceed to Payment →"}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
