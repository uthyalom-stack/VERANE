import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../public/storefront-theme.js", import.meta.url), "utf8");
const listeners = {};
const windowListeners = {};
const attributes = {};
const classes = new Set();

function classList() {
  return {
    toggle(name, enabled) {
      if (enabled) classes.add(name);
      else classes.delete(name);
    },
  };
}

const icon = { textContent: "" };
const button = {
  dataset: {},
  title: "",
  setAttribute(name, value) { attributes[name] = value; },
  querySelector(selector) {
    if (selector === "[data-theme-icon]") return icon;
    return null;
  },
};
const root = { dataset: {}, classList: classList(), style: {} };
const body = { dataset: {}, classList: classList(), style: {} };
const values = new Map([["verane-storefront-theme", "dark"]]);
const document = {
  documentElement: root,
  body,
  readyState: "complete",
  querySelectorAll(selector) { return selector === "[data-theme-toggle]" ? [button] : []; },
  addEventListener(name, callback) { listeners[name] = callback; },
};
const window = {
  localStorage: {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  },
  addEventListener(name, callback) { windowListeners[name] = callback; },
  dispatchEvent() {},
};
class CustomEvent {
  constructor(type, init) { this.type = type; this.detail = init?.detail; }
}

vm.runInNewContext(source, { document, window, CustomEvent });

assert.equal(root.dataset.storeTheme, "dark");
assert.equal(body.dataset.storeTheme, "dark");
assert.equal(button.dataset.theme, "dark");
assert.equal(attributes["aria-pressed"], "true");
assert.equal(icon.textContent, "☾");

let prevented = false;
listeners.click({
  target: { closest: () => button },
  preventDefault() { prevented = true; },
});

assert.equal(prevented, true);
assert.equal(root.dataset.storeTheme, "light");
assert.equal(body.dataset.storeTheme, "light");
assert.equal(values.get("verane-storefront-theme"), "light");
assert.equal(button.dataset.theme, "light");
assert.equal(attributes["aria-pressed"], "false");
assert.equal(icon.textContent, "☀");

windowListeners.storage({ key: "verane-storefront-theme", newValue: "dark" });
assert.equal(root.dataset.storeTheme, "dark");
assert.equal(body.dataset.storeTheme, "dark");
assert.equal(button.dataset.theme, "dark");

console.log("✓ Native storefront theme toggle, accessibility state and storage sync passed.");


const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const header = fs.readFileSync(new URL("../components/StorefrontHeader.jsx", import.meta.url), "utf8");
assert.match(header, /data-mobile-menu-toggle/);
assert.match(header, /fixed left-0 right-0 top-\[70px\] sm:top-\[76px\] bottom-\[68px\]/);
assert.match(css, /verane-mobile-drawer[\s\S]*?pointer-events: auto !important/);
assert.match(css, /data-store-theme=\"light\" \.verane-homepage-copy \.homepage-copy-title[\s\S]*?color: #40372f !important/);
console.log("✓ Mobile drawer viewport positioning and light-mode copy contrast passed.");
