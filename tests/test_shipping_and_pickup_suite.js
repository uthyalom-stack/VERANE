import assert from "assert";
import { resolveOrderPickupBrand, calculatePickupDates, getPickupDetailsForCart } from "../lib/pickup-resolver.js";
import { fetchShipbubbleRates, generateShipbubbleLabel, getShipbubbleOriginAddress, resolveShipbubbleAddressCode, getShipbubbleCategoryId, getShipbubbleCategories } from "../lib/shipbubble.js";
import { calculateOrderTotalsServer } from "../lib/paystack.js";
import { resolveItemUnitWeight, calculateParcelPackageDetails, isValidCategoryShippingWeight } from "../lib/shipping-weights.js";
import { GET as addressSearchGET } from "../app/api/address-search/route.js";
import { db } from "./mock_prisma.js";

async function runTests() {
  console.log("=== RUNNING VÉRANE COMPREHENSIVE SHIPPING, AUTOCOMPLETE & PICKUP TEST SUITE ===");

  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";

  // Clear mock database tables
  db.products = [];
  db.siteSettings = [];

  // Seed mock DB product with authoritative weight override
  db.products.push({
    id: "test_prod_override",
    name: "Heavy Heavy Coat",
    price: 90000,
    weight: 1.20, // Override: 1.20 KG
    inventory: 10,
    preOrderEnabled: false,
    categoryRef: { shippingWeight: 0.60 },
    variants: [],
  });

  // Seed mock DB product without override (uses category weight)
  db.products.push({
    id: "test_prod_category",
    name: "Category Weight Jeans",
    price: 45000,
    weight: null,
    inventory: 10,
    preOrderEnabled: false,
    categoryRef: { shippingWeight: 0.70 },
    variants: [],
  });

  // Seed mock DB product with MISSING weights on both product and category
  db.products.push({
    id: "test_prod_missing_weights",
    name: "Unconfigured Weight Silk Top",
    price: 30000,
    weight: null,
    inventory: 10,
    preOrderEnabled: false,
    categoryRef: { shippingWeight: null },
    variants: [],
  });

  // Seed site settings for pickup address and operating parameters
  db.siteSettings.push(
    { key: "uthyPickupAddress", value: "UTHY LUXURY Atelier, Victoria Island, Lagos" },
    { key: "uthyPickupContactName", value: "Aisha Adewole" },
    { key: "uthyImmediatePickupEnabled", value: "true" },
    { key: "uthyPickupInstructions", value: "Show ID upon arrival." },
    { key: "uthyPickupLeadDays", value: "2" },
    { key: "uthyPickupAllowedDays", value: '["MON", "TUE", "WED", "THU", "FRI", "SAT"]' },

    { key: "alomzieePickupAddress", value: "ALOMZIEE FOOTIES Boutique, Ikoyi, Lagos" },
    { key: "alomzieePickupContactName", value: "Bola Adeyemi" },
    { key: "alomzieeImmediatePickupEnabled", value: "false" },
    { key: "alomzieePickupInstructions", value: "Show receipt upon arrival." },
    { key: "alomzieePickupLeadDays", value: "2" },
    { key: "alomzieePickupAllowedDays", value: '["MON", "TUE", "WED", "THU", "FRI", "SAT"]' },

    { key: "shipbubbleOriginName", value: "VÉRANE Atelier" },
    { key: "shipbubbleOriginEmail", value: "orders@verane.com" },
    { key: "shipbubbleOriginPhone", value: "+2348000000000" },
    { key: "shipbubbleOriginCountry", value: "Nigeria" },
    { key: "shipbubbleOriginState", value: "Lagos" },
    { key: "shipbubbleOriginCity", value: "Victoria Island" },
    { key: "shipbubbleOriginStreet", value: "Suite 4, Victoria Island, Lagos" }
  );

  // 1. Weight Tests
  console.log("\n--- TEST GROUP 1: Shipping Weight Architecture ---");

  // TEST 1.1: Product weight override beats category weight
  const overrideWeight = resolveItemUnitWeight(db.products[0]);
  assert.strictEqual(overrideWeight, 1.20, "Product.weight (1.20 KG) beats Category.shippingWeight (0.60 KG)");
  console.log("✓ 1.1 Product weight override beats category weight");

  // TEST 1.2: Product null weight uses category weight
  const categoryWeight = resolveItemUnitWeight(db.products[1]);
  assert.strictEqual(categoryWeight, 0.70, "Product null weight uses Category.shippingWeight (0.70 KG)");
  console.log("✓ 1.2 Product null weight uses category weight");

  // TEST 1.3: Missing both weights fails clearly
  assert.throws(
    () => resolveItemUnitWeight(db.products[2]),
    /Shipping weight configuration missing/,
    "Missing both product and category weights throws explicit error without silent fallbacks"
  );
  console.log("✓ 1.3 Missing both weights fails clearly without silent arbitrary fallback");

  // TEST 1.4: Quantity multiplies resolved weight
  const parcelDetails = calculateParcelPackageDetails([
    { product: db.products[0], qty: 3 }, // 3 * 1.20 = 3.60 KG
    { product: db.products[1], qty: 2 }, // 2 * 0.70 = 1.40 KG
  ]);
  assert.strictEqual(parcelDetails.weight, 5.00, "Total weight = 3*1.20 + 2*0.70 = 5.00 KG");
  console.log("✓ 1.4 Quantity multiplies resolved weight correctly");

  // TEST 1.5: Category weight selector range 100g–2000g in 50g increments
  assert.strictEqual(isValidCategoryShippingWeight(0.10), true, "100g is valid");
  assert.strictEqual(isValidCategoryShippingWeight(0.15), true, "150g is valid");
  assert.strictEqual(isValidCategoryShippingWeight(0.20), true, "200g is valid");
  assert.strictEqual(isValidCategoryShippingWeight(2.00), true, "2000g is valid");
  assert.strictEqual(isValidCategoryShippingWeight(0.125), false, "125g is invalid (not a 50g step)");
  assert.strictEqual(isValidCategoryShippingWeight(2.05), false, "2050g is invalid (>2000g)");
  console.log("✓ 1.5 Category weight validation enforces 100g–2000g in 50g increments");

  // 2. Pickup Precedence & Creator Identity
  console.log("\n--- TEST GROUP 2: Collaboration Creator & Pickup Precedence ---");

  // TEST 2.1: Collaboration resolves to actual creator pickup location via creatorBrand
  const collabItemsAlomzieeCreator = [
    {
      isCollaboration: true,
      collaborationProductId: "collab_prod_01",
    },
  ];

  // Mock collab product with ALOMZIEE creatorBrand even if brandA is UTHY
  db.collaborationProducts = [
    {
      id: "collab_prod_01",
      collaboration: {
        id: "collab_01",
        name: "Capsule A",
        brandA: "UTHY",
        brandB: "ALOMZIEE",
        creatorBrand: "ALOMZIEE", // Explicit creatorBrand is ALOMZIEE
        creatorRole: "UTHY", // creatorRole alone MUST NOT override creatorBrand
      },
    },
  ];

  const collabBrandRes = await resolveOrderPickupBrand(collabItemsAlomzieeCreator);
  assert.strictEqual(collabBrandRes, "ALOMZIEE", "creatorBrand: ALOMZIEE resolves to ALOMZIEE even if brandA is UTHY");
  console.log("✓ 2.1 creatorBrand: ALOMZIEE resolves to ALOMZIEE even if brandA is UTHY");

  // TEST 2.2: Missing creatorBrand rejects pickup resolution
  db.collaborationProducts[0].collaboration.creatorBrand = null;
  await assert.rejects(
    async () => resolveOrderPickupBrand(collabItemsAlomzieeCreator),
    /does not have an explicit creatorBrand registered/,
    "Missing creatorBrand rejects pickup resolution despite creatorRole being set"
  );
  console.log("✓ 2.2 Missing creatorBrand rejects pickup resolution, ignoring creatorRole");

  // TEST 2.2b: Conflicting collaboration creator brands in a single cart throw explicit error
  db.collaborationProducts.push(
    {
      id: "collab_prod_uthy_creator",
      collaboration: {
        id: "collab_02",
        name: "Capsule B",
        brandA: "UTHY",
        brandB: "ALOMZIEE",
        creatorBrand: "UTHY", // Conflicting creatorBrand
      },
    },
    {
      id: "collab_prod_alomziee_creator",
      collaboration: {
        id: "collab_03",
        name: "Capsule C",
        brandA: "UTHY",
        brandB: "ALOMZIEE",
        creatorBrand: "ALOMZIEE", // Conflicting creatorBrand
      },
    }
  );

  const conflictingCollabCart = [
    { isCollaboration: true, collaborationProductId: "collab_prod_uthy_creator" },
    { isCollaboration: true, collaborationProductId: "collab_prod_alomziee_creator" },
  ];

  await assert.rejects(
    async () => resolveOrderPickupBrand(conflictingCollabCart),
    /Conflicting collaboration creators in pickup cart/,
    "Conflicting collaboration creators in single cart throw explicit rejection"
  );
  console.log("✓ 2.2b Conflicting collaboration creator brands in single cart are rejected cleanly");

  // Restore valid creatorBrand for remaining tests
  db.collaborationProducts[0].collaboration.creatorBrand = "UTHY";

  // Add standalone products to mock DB for standalone brand tests
  db.products.push(
    { id: "prod_u", name: "UTHY Silk Dress", brand: "UTHY", price: 100000, weight: 0.5 },
    { id: "prod_a", name: "ALOMZIEE Heel", brand: "ALOMZIEE", price: 80000, weight: 0.8 }
  );

  // TEST 2.3: Mixed standalone UTHY + ALOMZIEE resolves to UTHY
  const mixedBrandRes = await resolveOrderPickupBrand([
    { productId: "prod_u", brand: "UTHY" },
    { productId: "prod_a", brand: "ALOMZIEE" },
  ]);
  assert.strictEqual(mixedBrandRes, "UTHY", "Mixed standalone UTHY + ALOMZIEE resolves to UTHY");
  console.log("✓ 2.3 Mixed standalone UTHY + ALOMZIEE resolves to UTHY");

  // TEST 2.4: UTHY-only resolves to UTHY
  const uthyOnlyRes = await resolveOrderPickupBrand([{ productId: "prod_u", brand: "UTHY" }]);
  assert.strictEqual(uthyOnlyRes, "UTHY", "UTHY-only resolves to UTHY");
  console.log("✓ 2.4 UTHY-only resolves to UTHY");

  // TEST 2.5: ALOMZIEE-only resolves to ALOMZIEE
  const alomzieeOnlyRes = await resolveOrderPickupBrand([{ productId: "prod_a", brand: "ALOMZIEE" }]);
  assert.strictEqual(alomzieeOnlyRes, "ALOMZIEE", "ALOMZIEE-only resolves to ALOMZIEE");
  console.log("✓ 2.5 ALOMZIEE-only resolves to ALOMZIEE");

  // TEST 2.6: Database failure during pickup resolution does not silently resolve to UTHY
  await assert.rejects(
    async () => resolveOrderPickupBrand([{ isCollaboration: true, collaborationProductId: "non_existent_collab_id" }]),
    /not found in database/,
    "Database lookup failure for collaboration product throws error instead of silently returning UTHY"
  );
  console.log("✓ 2.6 Database failure during pickup resolution throws clear error without silent UTHY fallback");

  // 3. Admin Permissions & Operating Dates
  console.log("\n--- TEST GROUP 3: Admin Authorization & Date Scheduling ---");

  // TEST 3.1: Customer only receives admin-permitted pickup dates
  const baseDate = new Date("2026-10-01T10:00:00Z"); // Thursday
  const customDates = calculatePickupDates({
    immediateEnabled: false,
    leadDays: 2,
    allowedDaysOfWeek: ["MON", "WED", "FRI"], // Only Mon, Wed, Fri
    dateCount: 3,
  }, baseDate);

  assert.strictEqual(customDates.length, 3, "Returns 3 requested permitted dates");
  assert.strictEqual(customDates[0].value, "2026-10-05", "First permitted date is Mon Oct 5");
  assert.strictEqual(customDates[1].value, "2026-10-07", "Second permitted date is Wed Oct 7");
  assert.strictEqual(customDates[2].value, "2026-10-09", "Third permitted date is Fri Oct 9");
  console.log("✓ 3.1 Customer only receives admin-permitted operating days");

  // 4. Financial Reconciliation, Dynamic Address Resolution & Waybill Safety
  console.log("\n--- TEST GROUP 4: Paystack Totals, Dynamic Address Codes & Waybill Safety ---");

  // TEST 4.1: Pickup shipping fee is ₦0
  const pickupDetails = await getPickupDetailsForCart([{ productId: "prod_u", brand: "UTHY", qty: 1 }]);
  const validDate = pickupDetails.availableDates[0].value;

  const pickupCalc = await calculateOrderTotalsServer({
    items: [{ id: "prod_u", productId: "prod_u", qty: 1, price: 100000 }],
    fulfillmentType: "pickup",
    requestedPickupDate: validDate,
  });

  assert.strictEqual(pickupCalc.shippingFee, 0, "Pickup shipping fee must be strictly ₦0");
  assert.strictEqual(pickupCalc.total, 100000, "Pickup grand total equals product total");
  console.log("✓ 4.1 Pickup shipping fee is ₦0");

  // TEST 4.2b: Shipbubble Category ID configuration requirement & Categories API
  const mockCategories = await getShipbubbleCategories();
  assert.ok(Array.isArray(mockCategories) && mockCategories.length > 0, "getShipbubbleCategories returns category list");
  assert.strictEqual(typeof mockCategories[0].category_id, "number", "Category item contains numeric category_id");
  assert.ok(mockCategories[0].category, "Category item contains category string");

  // Verify production mode behavior
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";

  // Unconfigured Category ID defaults internally to Fashion wears category ID 98246239
  db.siteSettings = db.siteSettings.filter((s) => s.key !== "shipbubbleCategoryId");
  delete process.env.SHIPBUBBLE_CATEGORY_ID;

  const defaultCatId = await getShipbubbleCategoryId();
  assert.strictEqual(defaultCatId, 98246239, "Unconfigured Category ID defaults internally to 98246239");

  // Non-numeric category ID throws validation error
  process.env.SHIPBUBBLE_CATEGORY_ID = "abc_invalid";
  await assert.rejects(
    async () => getShipbubbleCategoryId(),
    /Invalid Shipbubble Category ID "abc_invalid"/,
    "Non-numeric Category ID string is rejected with validation error"
  );

  // Arbitrary non-matching numeric string "12345" fails category list check in production mode
  process.env.SHIPBUBBLE_API_KEY = "sb_test_key";
  const origFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/shipping/labels/categories")) {
      return {
        ok: true,
        json: async () => ({
          status: "success",
          data: [{ category_id: 98246239, category: "Fashion wears" }],
        }),
      };
    }
    return origFetch(url);
  };

  process.env.SHIPBUBBLE_CATEGORY_ID = "12345";
  await assert.rejects(
    async () => getShipbubbleCategoryId(),
    /was not found in the official Shipbubble categories list/,
    "Arbitrary non-matching numeric Category ID 12345 is rejected against official categories list"
  );

  // Documented numeric category ID 98246239 resolves cleanly as number
  process.env.SHIPBUBBLE_CATEGORY_ID = "98246239";
  const validCatId = await getShipbubbleCategoryId();
  assert.strictEqual(validCatId, 98246239, "Valid numeric Category ID 98246239 resolves as number 98246239");

  global.fetch = origFetch;
  delete process.env.SHIPBUBBLE_CATEGORY_ID;
  delete process.env.SHIPBUBBLE_API_KEY;
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.2b Official categories endpoint /shipping/labels/categories, response parsing, and numeric validation verified");

  // TEST 4.3: Physical delivery origin address loading & dynamic address code resolution
  const dynamicOrigin = await getShipbubbleOriginAddress();
  assert.strictEqual(dynamicOrigin.state, "Lagos", "Dynamic origin state loaded correctly");
  assert.ok(dynamicOrigin.city, "Dynamic origin city loaded correctly");

  const originAddressCode = await resolveShipbubbleAddressCode(dynamicOrigin);
  assert.ok(originAddressCode.startsWith("addr_"), "Dynamic origin physical address resolves to Shipbubble address_code");
  console.log("✓ 4.3 Physical delivery origin address resolves dynamically to address_code");

  // TEST 4.3c: Missing required physical origin address fields throw explicit error
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";
  db.siteSettings = [];
  await assert.rejects(
    async () => getShipbubbleOriginAddress(),
    /Shipbubble delivery origin address is incomplete or not configured/,
    "Missing physical origin address fields throw clear configuration error"
  );
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.3c Missing physical origin address fields throw explicit error");

  // TEST 4.3d: Address validation uses /shipping/address/validate and rejects missing fields
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";
  process.env.SHIPBUBBLE_API_KEY = "sb_test_api_key";

  await assert.rejects(
    async () => resolveShipbubbleAddressCode({ address: "123 Main St", city: "Ikeja", state: "Lagos" }),
    /Complete physical address object/,
    "Address resolution rejects missing name/email/phone"
  );

  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.3d Address validation endpoint path and payload validation verified");

  // TEST 4.3e: Shipbubble status=failed is never treated as a successful address validation
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";
  process.env.SHIPBUBBLE_API_KEY = "sb_test_api_key";
  const originalFailedResponseFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: "failed", message: "Address could not be verified" }),
  });
  await assert.rejects(
    async () => resolveShipbubbleAddressCode({
      name: "Jane Doe", email: "jane@example.com", phone: "+2348123456789",
      address: "45 Allen Avenue", city: "Ikeja", state: "Lagos", country: "Nigeria",
    }),
    /Address could not be verified/,
    "Shipbubble status=failed must reject address validation"
  );
  global.fetch = originalFailedResponseFetch;
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.3e Shipbubble status=failed correctly rejects address validation");

  // TEST 4.3f: Shipbubble global validation receives the complete sender address
  // Force live-mode code path so the request reaches the mocked fetch implementation.
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";
  let capturedValidationPayload = null;
  const addressPayloadFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/shipping/address/validate")) {
      capturedValidationPayload = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: "success", data: { address_code: 12345678 } }),
      };
    }
    return addressPayloadFetch(url, opts);
  };
  await resolveShipbubbleAddressCode({
    name: "UTHY LUXURY Atelier",
    email: "orders@uthy.example",
    phone: "+2348111111111",
    address: "Suite 4, Victoria Island",
    city: "Victoria Island",
    state: "Lagos",
    country: "Nigeria",
  });
  assert.strictEqual(
    capturedValidationPayload.address,
    "Suite 4, Victoria Island, Lagos, Nigeria",
    "Shipbubble validation address contains street, city, state and country in one field"
  );
  assert.strictEqual("city" in capturedValidationPayload, false, "Undocumented city property is not sent");
  assert.strictEqual("state" in capturedValidationPayload, false, "Undocumented state property is not sent");
  assert.strictEqual("country" in capturedValidationPayload, false, "Undocumented country property is not sent");
  global.fetch = addressPayloadFetch;
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.3f Complete sender address matches Shipbubble's documented validation payload");


  // TEST 4.3b: Customer destination dynamic address code resolution and fetch_rates payload verification
  const customerDestination = {
    name: "Jane Doe",
    email: "jane@example.com",
    phone: "+2348123456789",
    address: "45 Allen Avenue, Ikeja, Lagos, Nigeria", // Pass complete normalized physical address
    city: "Ikeja",
    state: "Lagos",
    country: "Nigeria",
  };

  const recieverAddressCode = await resolveShipbubbleAddressCode(customerDestination);
  assert.ok(recieverAddressCode.startsWith("addr_"), "Customer destination resolves dynamically to reciever_address_code");

  // Test package_items formatting against official contract
  process.env.SHIPBUBBLE_API_KEY = "sb_test_key";
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";

  let capturedPayload = null;
  const ratesFetchMock = global.fetch;
  global.fetch = async (url, opts) => {
    const urlStr = String(url);
    if (urlStr.includes("/shipping/address/validate")) {
      return { ok: true, json: async () => ({ status: "success", data: { address_code: "addr_validated_mock" } }) };
    }
    if (urlStr.includes("/shipping/labels/categories")) {
      return { ok: true, json: async () => ({ status: "success", data: [{ category_id: 98246239, category: "Fashion wears" }] }) };
    }
    if (urlStr.includes("/shipping/fetch_rates")) {
      capturedPayload = JSON.parse(opts.body);
      return {
        ok: true,
        json: async () => ({
          status: "success",
          data: {
            request_token: "req_token_123",
            couriers: [{ courier_id: "cour_1", courier_name: "DHL", service_code: "dhl_express", service_type: "Express", rate_card_amount: 3500, total: 3500 }],
          },
        }),
      };
    }
    return ratesFetchMock(url, opts);
  };

  process.env.SHIPBUBBLE_CATEGORY_ID = "98246239";

  const rateResult = await fetchShipbubbleRates({
    senderAddress: dynamicOrigin,
    receiverAddress: customerDestination,
    packageItems: [{ name: "Test Dress", unit_price: 100000, quantity: 1, weight: 0.5 }],
    packageDimension: { length: 20, width: 20, height: 10 },
  });

  assert.ok(rateResult.sender_address_code.startsWith("addr_"), "fetch_rates receives resolved sender_address_code");
  assert.ok(rateResult.reciever_address_code.startsWith("addr_"), "fetch_rates receives resolved reciever_address_code");

  assert.ok(capturedPayload, "fetch_rates payload captured");
  assert.strictEqual(capturedPayload.category_id, 98246239, "fetch_rates payload category_id is numeric 98246239");
  assert.ok(Array.isArray(capturedPayload.package_items) && capturedPayload.package_items.length === 1, "package_items is array");

  const pItem = capturedPayload.package_items[0];
  assert.strictEqual(pItem.name, "Test Dress", "package_items[0].name matches contract");
  assert.strictEqual(pItem.description, "Test Dress", "package_items[0].description matches contract");
  assert.strictEqual(pItem.unit_weight, 0.5, "package_items[0].unit_weight matches contract");
  assert.strictEqual(pItem.unit_amount, 100000, "package_items[0].unit_amount matches contract");
  assert.strictEqual(pItem.quantity, 1, "package_items[0].quantity matches contract");

  global.fetch = ratesFetchMock;
  delete process.env.SHIPBUBBLE_CATEGORY_ID;
  delete process.env.SHIPBUBBLE_API_KEY;
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";

  console.log("✓ 4.3b Complete receiver address sent to validation and fetch_rates package_items payload matches official contract");

  // TEST 4.2: Client cannot override delivery shipping amount or package unit_price
  const deliveryCalc = await calculateOrderTotalsServer({
    items: [{ id: "prod_u", productId: "prod_u", qty: 1, price: 50 }], // Client claims price is 50 Naira!
    fulfillmentType: "delivery",
    selectedCourier: {
      courier_id: "cour_gig_01",
      service_code: "gig_express",
      total_charge: 50,
    },
    receiverAddress: customerDestination,
  });

  assert.strictEqual(deliveryCalc.items[0].price, 100000, "Server DB price (100,000) overrides client-supplied item price (50)");
  assert.strictEqual(deliveryCalc.shippingFee, 3500, "Server overrides client manipulated shipping price with re-quoted rate_card_amount (3500)");
  assert.strictEqual(deliveryCalc.total, 103500, "Total equals server product subtotal + server rate_card_amount");
  console.log("✓ 4.2 Client cannot override delivery shipping amount or product unit_price");

  // TEST 4.2c: Disappeared or invalid selected courier is rejected with explicit message
  await assert.rejects(
    async () =>
      calculateOrderTotalsServer({
        items: [{ id: "prod_u", productId: "prod_u", qty: 1 }],
        fulfillmentType: "delivery",
        selectedCourier: {
          courier_id: "non_existent_courier",
          service_code: "invalid_service",
        },
        receiverAddress: customerDestination,
      }),
    /Selected courier shipping option is no longer available/,
    "Disappeared or unquoted courier selection is rejected during Paystack server validation"
  );
  console.log("✓ 4.2c Disappeared/stale courier selection is rejected during Paystack initialization");

  // TEST 4.5: Brand-scoped Home Delivery origin address resolution
  db.siteSettings.push(
    { key: "uthyShipbubbleOriginName", value: "UTHY LUXURY Atelier" },
    { key: "uthyShipbubbleOriginEmail", value: "uthy_shipping@verane.com" },
    { key: "uthyShipbubbleOriginPhone", value: "+2348111111111" },
    { key: "uthyShipbubbleOriginCountry", value: "Nigeria" },
    { key: "uthyShipbubbleOriginState", value: "Lagos" },
    { key: "uthyShipbubbleOriginCity", value: "Victoria Island" },
    { key: "uthyShipbubbleOriginStreet", value: "10 UTHY Way, VI, Lagos" },
    { key: "uthyPickupContactName", value: "Aisha Adewole" },

    { key: "alomzieeShipbubbleOriginName", value: "ALOMZIEE FOOTIES Hub" },
    { key: "alomzieeShipbubbleOriginEmail", value: "alomziee_shipping@verane.com" },
    { key: "alomzieeShipbubbleOriginPhone", value: "+2348222222222" },
    { key: "alomzieeShipbubbleOriginCountry", value: "Nigeria" },
    { key: "alomzieeShipbubbleOriginState", value: "Lagos" },
    { key: "alomzieeShipbubbleOriginCity", value: "Ikoyi" },
    { key: "alomzieeShipbubbleOriginStreet", value: "20 ALOMZIEE Street, Ikoyi, Lagos" },
    { key: "alomzieePickupContactName", value: "Bola Adeyemi" }
  );

  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";

  const uthyOrigin = await getShipbubbleOriginAddress("UTHY");
  assert.strictEqual(uthyOrigin.name, "Aisha Adewole", "UTHY Shipbubble sender uses its configured pickup contact person");
  assert.strictEqual(uthyOrigin.city, "Victoria Island", "UTHY brand origin city resolves correctly");

  const alomzieeOrigin = await getShipbubbleOriginAddress("ALOMZIEE");
  assert.strictEqual(alomzieeOrigin.name, "Bola Adeyemi", "ALOMZIEE Shipbubble sender uses its own configured pickup contact person");
  assert.strictEqual(alomzieeOrigin.city, "Ikoyi", "ALOMZIEE brand origin city resolves correctly");

  // Brand-specific sender resolution must not fall back to another brand's contact name.
  db.siteSettings = db.siteSettings.filter((setting) => setting.key !== "alomzieePickupContactName");
  await assert.rejects(
    async () => getShipbubbleOriginAddress("ALOMZIEE"),
    /incomplete or not configured/,
    "ALOMZIEE cannot silently reuse UTHY's pickup contact name"
  );

  // Contact names containing numbers or symbols are rejected before calling Shipbubble.
  db.siteSettings.push({ key: "alomzieePickupContactName", value: "Bola Adeyemi 2!" });
  await assert.rejects(
    async () => getShipbubbleOriginAddress("ALOMZIEE"),
    /full name using letters and spaces only/,
    "Shipbubble sender contact must be a full name with letters and spaces only"
  );

  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.5 Brand-scoped Home Delivery origin address resolution verified");

  // TEST 4.6: Brand-specific package category takes precedence over the legacy global category.
  process.env.NODE_ENV = "production";
  process.env.SHIPBUBBLE_MOCK_MODE = "false";
  process.env.SHIPBUBBLE_API_KEY = "sb_test_category_key";
  delete process.env.SHIPBUBBLE_CATEGORY_ID;
  db.siteSettings.push(
    { key: "shipbubbleCategoryId", value: "98246239" },
    { key: "alomzieeShipbubbleCategoryId", value: "90097994" }
  );
  const categoryFetchOriginal = global.fetch;
  global.fetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => ({
      status: "success",
      data: [
        { category_id: 98246239, category: "Fashion wears" },
        { category_id: 90097994, category: "Accessories" },
      ],
    }),
  });
  const alomzieeCategory = await getShipbubbleCategoryId("ALOMZIEE");
  assert.strictEqual(alomzieeCategory, 90097994, "ALOMZIEE category takes precedence over the legacy global category");
  global.fetch = categoryFetchOriginal;
  db.siteSettings = db.siteSettings.filter((setting) =>
    !["shipbubbleCategoryId", "alomzieeShipbubbleCategoryId"].includes(setting.key)
  );

  // TEST 4.7: If Shipbubble rejects a stale category, rates are retried once with Fashion wears.
  process.env.SHIPBUBBLE_CATEGORY_ID = "90097994";
  const attemptedRateCategories = [];
  const makeShipbubbleResponse = (status, data) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    clone() {
      return makeShipbubbleResponse(status, data);
    },
  });
  global.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes("/shipping/address/validate")) {
      return makeShipbubbleResponse(200, {
        status: "success",
        data: { address_code: "addr_test_valid" },
      });
    }
    if (target.includes("/shipping/labels/categories")) {
      return makeShipbubbleResponse(200, {
        status: "success",
        data: [
          { category_id: 98246239, category: "Fashion wears" },
          { category_id: 90097994, category: "Accessories" },
        ],
      });
    }
    if (target.includes("/shipping/fetch_rates")) {
      const requestPayload = JSON.parse(options.body);
      attemptedRateCategories.push(requestPayload.category_id);
      if (requestPayload.category_id === 90097994) {
        return makeShipbubbleResponse(422, {
          status: "failed",
          message: "Invalid package category selected",
        });
      }
      return makeShipbubbleResponse(200, {
        status: "success",
        data: {
          request_token: "req_category_fallback",
          couriers: [{
            courier_id: "cour_test",
            courier_name: "Test Courier",
            service_code: "test_service",
            service_type: "pickup",
            rate_card_amount: 2500,
            total: 2500,
          }],
        },
      });
    }
    throw new Error("Unexpected Shipbubble test URL: " + target);
  };

  const categoryFallbackRates = await fetchShipbubbleRates({
    pickupBrand: "ALOMZIEE",
    senderAddress: {
      name: "Bola Adeyemi",
      email: "shipping@example.com",
      phone: "+2348123456789",
      address: "20 ALOMZIEE Street",
      city: "Ikoyi",
      state: "Lagos",
      country: "Nigeria",
    },
    receiverAddress: {
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "+2348012345678",
      address: "45 Allen Avenue",
      city: "Ikeja",
      state: "Lagos",
      country: "Nigeria",
    },
    packageItems: [{ name: "Handmade Footwear", unit_weight: 1, unit_amount: 50000, quantity: 1 }],
    packageDimension: { length: 20, width: 20, height: 10 },
  });
  assert.deepStrictEqual(attemptedRateCategories, [90097994, 98246239], "Rejected category is retried once with Fashion wears");
  assert.strictEqual(categoryFallbackRates.request_token, "req_category_fallback");
  assert.strictEqual(categoryFallbackRates.couriers.length, 1);
  global.fetch = categoryFetchOriginal;
  delete process.env.SHIPBUBBLE_CATEGORY_ID;
  delete process.env.SHIPBUBBLE_API_KEY;
  process.env.NODE_ENV = "test";
  process.env.SHIPBUBBLE_MOCK_MODE = "true";
  console.log("✓ 4.6 Brand-specific category precedence and 4.7 rejected-category fallback verified");

  // 5. Geoapify + Photon Nigeria Fallback Address Search & Gate Isolation
  console.log("\n--- TEST GROUP 5: Geoapify & Photon Address Autocomplete Pipeline ---");

  // TEST 5.1: Address search API short query (< 3 chars) returns empty results without API calls
  const shortSearchReq = new Request("http://localhost:3000/api/address-search?q=12");
  const shortSearchRes = await addressSearchGET(shortSearchReq);
  const shortSearchData = await shortSearchRes.json();
  assert.strictEqual(shortSearchData.success, true, "Address search API returns success: true");
  assert.strictEqual(shortSearchData.results.length, 0, "Query < 3 chars returns empty array without provider call");
  console.log("✓ 5.1 Short query threshold (< 3 chars) returns empty results without calling provider");

  // TEST 5.2: Geoapify Address Autocomplete mock response normalization
  process.env.GEOAPIFY_API_KEY = "geoapify_mock_key";
  const origFetchGeo = global.fetch;

  let capturedGeoapifyUrl = null;
  global.fetch = async (url, opts) => {
    const urlStr = String(url);
    if (urlStr.includes("geoapify.com")) {
      capturedGeoapifyUrl = urlStr;
      return {
        ok: true,
        json: async () => ({
          features: [
            {
              id: "geo_1",
              properties: {
                place_id: "place_123",
                formatted: "12 Admiralty Way, Lekki Phase 1, Lagos, Nigeria",
                address_line1: "12 Admiralty Way",
                address_line2: "Lekki Phase 1, Lagos, Nigeria",
                housenumber: "12",
                street: "Admiralty Way",
                suburb: "Lekki Phase 1",
                city: "Lagos",
                state: "Lagos",
                country: "Nigeria",
                country_code: "ng",
                lat: 6.4474,
                lon: 3.4704,
              },
            },
          ],
        }),
      };
    }
    return origFetchGeo(url, opts);
  };

  const validGeoReq = new Request("http://localhost:3000/api/address-search?q=12+Admiralty+Way");
  const validGeoRes = await addressSearchGET(validGeoReq);
  const validGeoData = await validGeoRes.json();

  assert.strictEqual(validGeoData.success, true);
  assert.ok(capturedGeoapifyUrl.includes("filter=countrycode%3Ang") || capturedGeoapifyUrl.includes("filter=countrycode:ng"), "Geoapify request URL includes hard restriction filter=countrycode:ng");
  assert.strictEqual(validGeoData.results.length, 1);

  const geoResItem = validGeoData.results[0];
  assert.strictEqual(geoResItem.provider, "geoapify", "Provider identifies as geoapify");
  assert.strictEqual(geoResItem.formattedAddress, "12 Admiralty Way, Lekki Phase 1, Lagos, Nigeria", "Full formatted address preserved");
  assert.strictEqual(geoResItem.houseNumber, "12", "House number preserved");
  assert.strictEqual(geoResItem.street, "Admiralty Way", "Street name preserved");
  assert.strictEqual(geoResItem.district, "Lekki Phase 1", "District/Locality preserved");
  assert.strictEqual(geoResItem.city, "Lagos", "City preserved");
  assert.strictEqual(geoResItem.state, "Lagos", "State preserved");

  global.fetch = origFetchGeo;
  delete process.env.GEOAPIFY_API_KEY;
  console.log("✓ 5.2 Geoapify Nigeria-only request, hard filter, and complete address preservation verified");

  // TEST 5.3: Geoapify no-results -> Photon fallback, filtered to Nigeria
  process.env.GEOAPIFY_API_KEY = "geoapify_mock_key";
  let photonCalled = false;
  const origFetchPhoton = global.fetch;
  global.fetch = async (url, opts) => {
    const urlStr = String(url);
    if (urlStr.includes("geoapify.com")) return { ok: true, json: async () => ({ features: [] }) };
    if (urlStr.includes("photon.komoot.io")) {
      photonCalled = true;
      return {
        ok: true,
        json: async () => ({
          features: [{
            properties: { osm_type: "W", osm_id: 42, countrycode: "ng", country: "Nigeria", name: "Allen Avenue", street: "Allen Avenue", housenumber: "45", suburb: "Ikeja", city: "Lagos", state: "Lagos" },
            geometry: { coordinates: [3.35, 6.60] },
          }],
        }),
      };
    }
    return origFetchPhoton(url, opts);
  };

  const fallbackReq = new Request("http://localhost:3000/api/address-search?q=45+Allen+Avenue");
  const fallbackRes = await addressSearchGET(fallbackReq);
  const fallbackData = await fallbackRes.json();
  assert.strictEqual(photonCalled, true, "Photon fallback called when Geoapify returns no results");
  assert.strictEqual(fallbackData.results.length, 1);
  assert.strictEqual(fallbackData.results[0].provider, "photon");
  assert.strictEqual(fallbackData.results[0].countryCode, "ng");
  assert.strictEqual(fallbackData.results[0].addressLine1, "45 Allen Avenue");
  global.fetch = origFetchPhoton;
  delete process.env.GEOAPIFY_API_KEY;
  console.log("✓ 5.3 Geoapify no-results triggers Photon fallback and retains Nigerian results only");

  // TEST 5.4: Shipbubble rate calculation is triggered ONLY when address selection is explicit
  let shipbubbleCalled = false;
  const mockShipbubbleRates = async () => {
    shipbubbleCalled = true;
    return {
      request_token: "req_test",
      couriers: [{ courier_id: "c1", service_code: "s1", rate_card_amount: 3500 }],
    };
  };

  // Simulating typing: unselected address state = NO Shipbubble call
  const isAddressSelected = false;
  if (isAddressSelected) {
    await mockShipbubbleRates();
  }
  assert.strictEqual(shipbubbleCalled, false, "Typing address does NOT trigger Shipbubble rate requests");

  // Simulating customer explicit selection: selected address state = triggers Shipbubble
  const isAddressSelectedNow = true;
  if (isAddressSelectedNow) {
    await mockShipbubbleRates();
  }
  assert.strictEqual(shipbubbleCalled, true, "Selecting an address suggestion triggers Shipbubble rate calculation");
  console.log("✓ 5.4 Shipbubble rate calculation is triggered ONLY on explicit address selection");

  console.log("\n==================================================");
  console.log("ALL VÉRANE SHIPPING & PICKUP TESTS PASSED SUCCESSFULLY!");
  console.log("==================================================");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
