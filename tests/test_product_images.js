import assert from "node:assert/strict";
import { parseProductImages, resolveProductImageUrl } from "../lib/product-images.js";

assert.equal(resolveProductImageUrl("https://pub-example.r2.dev/uploads/item.webp"), "/api/media/uploads/item.webp");
assert.equal(resolveProductImageUrl("/api/media/uploads/item.webp"), "/api/media/uploads/item.webp");
assert.equal(resolveProductImageUrl("https://images.example.com/item.jpg"), "https://images.example.com/item.jpg");
assert.deepEqual(parseProductImages(JSON.stringify(["https://pub-example.r2.dev/uploads/a.webp", "https://cdn.example.com/b.jpg"])), ["/api/media/uploads/a.webp", "https://cdn.example.com/b.jpg"]);
assert.deepEqual(parseProductImages('["/api/media/uploads/a.webp"]'), ["/api/media/uploads/a.webp"]);
assert.deepEqual(parseProductImages(""), []);
console.log("Product image URL normalization tests passed.");
