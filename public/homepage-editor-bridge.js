(function () {
  const params = new URLSearchParams(window.location.search);
  if (params.get("homepageEditorPreview") !== "1") return;
  window.__VERANE_HOMEPAGE_EDITOR_BRIDGE__ = true;
  let state = { sections: [], selectedSection: "hero", selectedLayer: "title", device: "desktop" };
  const defaults = {
    subtitle: { color: "#d0bd9d", fontSize: 12, align: "left", fontWeight: "600" },
    title: { color: "#ffffff", fontSize: 72, align: "left", fontWeight: "400" },
    description: { color: "#dedbd5", fontSize: 16, align: "left", fontWeight: "400" },
    button: { color: "#111111", fontSize: 12, align: "left", fontWeight: "700", backgroundColor: "#fbbf24", borderRadius: 999 },
    secondaryButton: { color: "#ffffff", fontSize: 12, align: "left", fontWeight: "700", backgroundColor: "transparent", borderRadius: 999 }
  };
  const imageDefaults = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100 };
  const safe = (value) => String(value || "").replace(/[^a-zA-Z0-9_-]/g, "");
  function findSection(key) { return state.sections.find((item) => item.key === key || item.id === key); }
  function post(type, payload = {}) { window.parent.postMessage({ type, ...payload }, window.location.origin); }

  function apply() {
    for (const section of state.sections) {
      const key = section.key || section.id;
      const root = document.querySelector('[data-homepage-section="' + safe(key) + '"]');
      const orderNode = document.querySelector('[data-homepage-order="' + safe(key) + '"]');
      if (orderNode) {
        orderNode.style.order = String(section.sortOrder ?? 0);
        orderNode.style.display = section.enabled === false ? "none" : "";
      }
      if (!root) continue;
      root.style.display = section.enabled === false ? "none" : "";
      const values = { subtitle: section.subtitle, title: section.title, description: section.description, button: section.buttonText, secondaryButton: section.secondaryButtonText };
      for (const [layer, value] of Object.entries(values)) {
        const node = root.querySelector('[data-homepage-layer="' + layer + '"]');
        if (!node) continue;
        if (value != null) node.textContent = String(value) + ((layer === "button" || layer === "secondaryButton") ? (layer === "button" ? " →" : "") : "");
        const config = { ...(defaults[layer] || {}), ...(section.copyLayout?.[layer] || {}) };
        node.style.color = config.color || "";
        node.style.fontSize = config.fontSize ? config.fontSize + "px" : "";
        node.style.fontWeight = config.fontWeight || "";
        node.style.textAlign = config.align || "";
        if (layer === "button" || layer === "secondaryButton") {
          node.style.backgroundColor = config.backgroundColor || "";
          node.style.borderRadius = Number.isFinite(Number(config.borderRadius)) ? config.borderRadius + "px" : "";
        }
        node.style.outline = key === state.selectedSection && state.selectedLayer === layer ? "2px solid #fbbf24" : "";
        node.style.outlineOffset = "5px";
        node.style.cursor = "pointer";
      }
      const imageNode = root.querySelector("[data-homepage-image]");
      if (imageNode) {
        if (section.image && imageNode.src !== section.image) imageNode.src = section.image;
        const cfg = { ...imageDefaults, ...(section.copyLayout?.image?.[state.device] || {}) };
        Object.assign(imageNode.style, {
          objectPosition: cfg.x + "% " + cfg.y + "%",
          objectFit: cfg.fit,
          transform: "scale(" + cfg.zoom + ")",
          filter: "brightness(" + cfg.brightness + "%) contrast(" + cfg.contrast + "%) saturate(" + cfg.saturation + "%) blur(" + cfg.blur + "px)",
          opacity: String(cfg.opacity / 100),
          outline: key === state.selectedSection && state.selectedLayer === "image" ? "3px solid #fbbf24" : "",
          outlineOffset: "-3px",
          cursor: "pointer"
        });
      }
      const overlay = root.querySelectorAll("[data-homepage-overlay]");
      const opacity = (section.copyLayout?.image?.[state.device]?.overlayOpacity ?? 100) / 100;
      overlay.forEach((node) => { node.style.opacity = String(opacity); });
      root.style.outline = key === state.selectedSection && state.selectedLayer === "section" ? "2px solid #fbbf24" : "";
      root.style.outlineOffset = "-3px";
    }
    document.documentElement.dataset.veraneEditorPreview = "true";
  }

  function selectFromClick(event) {
    const root = event.target.closest?.("[data-homepage-section]");
    if (!root) return;
    const sectionKey = root.dataset.homepageSection;
    const layerNode = event.target.closest?.("[data-homepage-layer]");
    const imageNode = event.target.closest?.("[data-homepage-image]");
    const layerKey = imageNode ? "image" : (layerNode?.dataset.homepageLayer || (root.querySelector("[data-homepage-image]") ? "image" : "title"));
    event.preventDefault();
    event.stopPropagation();
    post("VERANE_EDITOR_SELECT", { sectionKey, layerKey });
    state.selectedSection = sectionKey;
    state.selectedLayer = layerKey;
    apply();
  }
  function stopLinks(event) {
    if (event.target.closest?.("a")) event.preventDefault();
  }
  function receive(event) {
    if (event.origin !== window.location.origin || event.data?.type !== "VERANE_EDITOR_STATE") return;
    state = {
      sections: Array.isArray(event.data.sections) ? event.data.sections : [],
      selectedSection: event.data.selectedSection || "hero",
      selectedLayer: event.data.selectedLayer || "title",
      device: event.data.device || "desktop"
    };
    apply();
  }
  window.addEventListener("message", receive);
  document.addEventListener("click", selectFromClick, true);
  document.addEventListener("click", stopLinks, true);
  post("VERANE_EDITOR_READY");
})();