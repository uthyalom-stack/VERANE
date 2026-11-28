import assert from "node:assert/strict";
import { normalizeSiteUrl } from "../lib/site-url.js";

assert.equal(
  normalizeSiteUrl("verane.aishatadewole523.workers.dev"),
  "https://verane.aishatadewole523.workers.dev"
);
assert.equal(
  normalizeSiteUrl("https://example.com/"),
  "https://example.com"
);
assert.equal(
  normalizeSiteUrl("http://localhost:3000"),
  "http://localhost:3000"
);
assert.equal(
  normalizeSiteUrl(""),
  "https://verane.vercel.app"
);
assert.equal(
  normalizeSiteUrl("not a valid url"),
  "https://verane.vercel.app"
);

console.log("✓ Public site URL normalization tests passed.");
