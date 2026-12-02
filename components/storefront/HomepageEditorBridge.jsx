"use client";

import { useEffect } from "react";

export default function HomepageEditorBridge() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("homepageEditorPreview") !== "1") return;

    let state = { sections: [], selectedSection: "hero", selectedLayer: "title", device: "desktop" };
    let active = null;
    let lastFocusedSection = null;

    const defaults = {
      subtitle: { x: 8, y: 18, color: "#d0bd9d", fontSize: 12, align: "left" },
      title: { x: 8, y: 34, color: "#ffffff", fontSize: 72, align: "left" },
      description: { x: 8, y: 57, color: "#dedbd5", fontSize: 14, align: "left" },
      button: { x: 8, y: 78, color: "#111111", fontSize: 11, align: "left" },
      secondaryButton: { x: 42, y: 78, color: "#ffffff", fontSize: 11, align: "left" },
    };
    const imageDefaults = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100 };

    function sectionData(key) {
      return state.sections.find((item) => item.key === key || item.id === key);
    }
    function setLayerStyle(node, section, layerKey) {
      const saved = section.copyLayout?.[layerKey] || {};
      const value = { ...(defaults[layerKey] || {}), ...saved };
      node.style.position = "absolute";
      node.style.left = `${Math.max(0, Math.min(100, Number(value.x) || 0))}%`;
      node.style.top = `${Math.max(0, Math.min(100, Number(value.y) || 0))}%`;
      node.style.transform = "translate(-8%, -20%)";
      node.style.zIndex = "20";
      node.style.textAlign = value.align || "left";
      node.style.color = value.color || "#fff";
      node.style.fontSize = `${value.fontSize || 16}px`;
      node.dataset.editorLayer = layerKey;
      node.style.cursor = "move";
      node.style.touchAction = "none";
    }
    function apply() {
      for (const section of state.sections) {
        const key = section.key || section.id;
        const root = document.querySelector(`[data-homepage-section="${CSS.escape(key)}"]`);
        if (!root) continue;
        if (key === state.selectedSection && lastFocusedSection !== key) {
          root.scrollIntoView({ behavior: "smooth", block: "center" });
          lastFocusedSection = key;
        }
        const orderNode = document.querySelector(`[data-homepage-order="${CSS.escape(key)}"]`);
        if (orderNode) {
          orderNode.style.order = String(section.sortOrder ?? orderNode.style.order ?? 0);
          orderNode.style.display = section.enabled === false ? "none" : "";
        }
        root.style.display = section.enabled === false ? "none" : "";
        root.style.touchAction = key === state.selectedSection && state.selectedLayer === "image" ? "none" : "";
        const values = {
          subtitle: section.subtitle,
          title: section.title,
          description: section.description,
          button: section.buttonText,
          secondaryButton: section.secondaryButtonText,
        };
        for (const [layer, value] of Object.entries(values)) {
          const node = root.querySelector(`[data-homepage-layer="${layer}"]`);
          if (!node) continue;
          if (value != null) {
            if (layer === "button" || layer === "secondaryButton") {
              const arrow = layer === "button" ? " →" : "";
              node.textContent = String(value) + arrow;
            } else node.textContent = String(value);
          }
          setLayerStyle(node, section, layer);
          node.style.outline = key === state.selectedSection && state.selectedLayer === layer ? "2px dashed #fbbf24" : "";
          node.style.outlineOffset = "5px";
        }
        const imageNode = root.querySelector("[data-homepage-image]");
        if (imageNode) {
          imageNode.src = section.image || "";
          const cfg = { ...imageDefaults, ...(section.copyLayout?.image?.[state.device] || {}) };
          Object.assign(imageNode.style, {
            objectPosition: `${cfg.x}% ${cfg.y}%`,
            objectFit: cfg.fit,
            transform: `scale(${cfg.zoom})`,
            filter: `brightness(${cfg.brightness}%) contrast(${cfg.contrast}%) saturate(${cfg.saturation}%) blur(${cfg.blur}px)`,
            opacity: String(cfg.opacity / 100),
            cursor: key === state.selectedSection && state.selectedLayer === "image" ? "move" : "crosshair",
          });
        }
        const overlay = root.querySelectorAll("[data-homepage-overlay]");
        const opacity = (section.copyLayout?.image?.[state.device]?.overlayOpacity ?? 100) / 100;
        overlay.forEach((node) => { node.style.opacity = String(opacity); });
      }
      document.documentElement.dataset.veraneEditorPreview = "true";
    }

    function post(type, payload = {}) {
      window.parent.postMessage({ type, ...payload }, window.location.origin);
    }
    function pointerDown(event) {
      const layerNode = event.target.closest?.("[data-homepage-layer]");
      const imageNode = event.target.closest?.("[data-homepage-image]");
      const root = event.target.closest?.("[data-homepage-section]");
      if (!root) return;
      const sectionKey = root.dataset.homepageSection;
      let layerKey = layerNode?.dataset.homepageLayer || null;
      if (imageNode) layerKey = "image";
      if (sectionKey === state.selectedSection && state.selectedLayer === "image" && !layerNode) layerKey = "image";
      if (!layerKey) return;
      event.preventDefault();
      event.stopPropagation();
      post("VERANE_EDITOR_SELECT", { sectionKey, layerKey });
      const section = sectionData(sectionKey);
      if (!section) return;
      const rect = root.getBoundingClientRect();
      const current = layerKey === "image"
        ? { ...imageDefaults, ...(section.copyLayout?.image?.[state.device] || {}) }
        : { ...(defaults[layerKey] || {}), ...(section.copyLayout?.[layerKey] || {}) };
      active = { sectionKey, layerKey, rect, startX: event.clientX, startY: event.clientY, x: Number(current.x), y: Number(current.y), moved: false };
      document.body.style.userSelect = "none";
    }
    function pointerMove(event) {
      if (!active) return;
      const dx = event.clientX - active.startX;
      const dy = event.clientY - active.startY;
      if (Math.abs(dx) + Math.abs(dy) > 2) active.moved = true;
      const direction = active.layerKey === "image" ? -1 : 1;
      const x = Math.max(0, Math.min(100, active.x + direction * dx / Math.max(active.rect.width, 1) * 100));
      const y = Math.max(0, Math.min(100, active.y + direction * dy / Math.max(active.rect.height, 1) * 100));
      if (active.layerKey === "image") {
        const imageNode = document.querySelector(`[data-homepage-section="${CSS.escape(active.sectionKey)}"] [data-homepage-image]`);
        if (imageNode) imageNode.style.objectPosition = `${Math.round(x)}% ${Math.round(y)}%`;
      } else {
        const node = document.querySelector(`[data-homepage-section="${CSS.escape(active.sectionKey)}"] [data-homepage-layer="${active.layerKey}"]`);
        if (node) { node.style.left = `${x}%`; node.style.top = `${y}%`; }
      }
      active.nextX = Math.round(x);
      active.nextY = Math.round(y);
    }
    function pointerUp() {
      if (!active) return;
      if (active.moved) post("VERANE_EDITOR_MOVE", { sectionKey: active.sectionKey, layerKey: active.layerKey, x: active.nextX ?? active.x, y: active.nextY ?? active.y });
      active = null;
      document.body.style.userSelect = "";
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
        device: event.data.device || "desktop",
      };
      apply();
    }
    window.addEventListener("message", receive);
    document.addEventListener("pointerdown", pointerDown, true);
    document.addEventListener("pointermove", pointerMove, true);
    document.addEventListener("pointerup", pointerUp, true);
    document.addEventListener("pointercancel", pointerUp, true);
    document.addEventListener("click", stopLinks, true);
    post("VERANE_EDITOR_READY");
    return () => {
      window.removeEventListener("message", receive);
      document.removeEventListener("pointerdown", pointerDown, true);
      document.removeEventListener("pointermove", pointerMove, true);
      document.removeEventListener("pointerup", pointerUp, true);
      document.removeEventListener("pointercancel", pointerUp, true);
      document.removeEventListener("click", stopLinks, true);
    };
  }, []);
  return null;
}
