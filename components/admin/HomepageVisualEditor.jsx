"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const LAYERS = [
  { key: "subtitle", label: "Subtitle", sample: "UTHY LUXURY" },
  { key: "title", label: "Heading", sample: "CLOTHED DIFFERENTLY." },
  { key: "description", label: "Description", sample: "Made with intention. Designed to stand apart." },
  { key: "button", label: "Main button", sample: "EXPLORE COLLECTION" },
  { key: "secondaryButton", label: "Second button", sample: "DISCOVER MORE" },
];
const DEFAULTS = {
  subtitle: { x: 8, y: 18, color: "#d0bd9d", fontSize: 12, align: "left" },
  title: { x: 8, y: 34, color: "#ffffff", fontSize: 72, align: "left" },
  description: { x: 8, y: 57, color: "#dedbd5", fontSize: 14, align: "left" },
  button: { x: 8, y: 78, color: "#111111", fontSize: 11, align: "left" },
  secondaryButton: { x: 42, y: 78, color: "#ffffff", fontSize: 11, align: "left" },
};
const IMAGE_DEFAULTS = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100 };
const readLayer = (layout, key) => ({ ...DEFAULTS[key], ...(layout?.[key] || {}) });
const getSectionId = (section) => String(section?.key || section?.id || "");
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

export default function HomepageVisualEditor({ sections = [], onChange }) {
  const [sectionId, setSectionId] = useState("");
  const [layerKey, setLayerKey] = useState("title");
  const [device, setDevice] = useState("desktop");
  const previewRef = useRef(null);
  const dragRef = useRef(null);
  const lastPointRef = useRef(null);
  const [previewScale, setPreviewScale] = useState(1);

  const sectionKey = sectionId || getSectionId(sections[0]);
  const design = useMemo(() => {
    const mobile = device === "mobile";
    const height = mobile
      ? (sectionKey === "hero" ? 844 : ["uthy", "alomziee", "collaborations", "story"].includes(sectionKey) ? 585 : 520)
      : (sectionKey === "hero" ? 900 : ["uthy", "alomziee"].includes(sectionKey) ? 675 : ["collaborations", "story"].includes(sectionKey) ? 585 : 520);
    return { width: mobile ? 390 : 1440, height };
  }, [device, sectionKey]);

  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const measure = () => {
      const availableWidth = node.clientWidth;
      const availableHeight = Math.min(window.innerHeight * 0.62, 560);
      setPreviewScale(Math.min(availableWidth / design.width, availableHeight / design.height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [design]);

  useEffect(() => {
    if (!sections.length) { setSectionId(""); return; }
    if (!sections.some((item) => getSectionId(item) === sectionId)) setSectionId(getSectionId(sections[0]));
  }, [sections, sectionId]);

  const section = sections.find((item) => getSectionId(item) === sectionId) || sections[0];
  const layout = section?.copyLayout || {};
  const availableLayers = useMemo(() => LAYERS.filter(({ key }) => {
    if (key === "subtitle") return Boolean(section?.subtitle);
    if (key === "title") return Boolean(section?.title);
    if (key === "description") return Boolean(section?.description);
    if (key === "button") return Boolean(section?.buttonText);
    return Boolean(section?.secondaryButtonText);
  }), [section]);
  useEffect(() => {
    if (availableLayers.length && !availableLayers.some((item) => item.key === layerKey)) setLayerKey(availableLayers[0].key);
  }, [availableLayers, layerKey]);

  if (!section) return null;
  const imageSettings = { ...IMAGE_DEFAULTS, ...(layout?.image?.[device] || {}) };
  const selected = readLayer(layout, layerKey);
  const hasImage = Boolean(section.image);
  const sectionOverlay = {
    hero: "linear-gradient(to bottom,rgba(0,0,0,.8),rgba(0,0,0,.5),#070707),linear-gradient(to right,rgba(0,0,0,.9),rgba(0,0,0,.3),transparent)",
    uthy: "linear-gradient(to right,#000,rgba(0,0,0,.75),transparent)",
    alomziee: "linear-gradient(to right,#000,rgba(0,0,0,.75),transparent)",
    collaborations: "linear-gradient(to right,#000,rgba(0,0,0,.85),transparent)",
    story: "linear-gradient(rgba(0,0,0,.75),rgba(0,0,0,.75))",
  }[section.key] || "none";

  function updateLayer(key, patch) {
    if (!section) return;
    const next = { ...(section.copyLayout || {}), [key]: { ...readLayer(section.copyLayout, key), ...patch } };
    onChange(section.id || section.key, "copyLayout", next);
  }
  function updateImage(patch) {
    const current = section.copyLayout || {};
    const image = current.image || {};
    const next = {
      ...current,
      image: {
        ...image,
        [device]: { ...IMAGE_DEFAULTS, ...(image[device] || {}), ...patch },
      },
    };
    onChange(section.id || section.key, "copyLayout", next);
  }
  function layerText(key) {
    if (key === "subtitle") return section.subtitle;
    if (key === "title") return section.title;
    if (key === "description") return section.description;
    if (key === "button") return section.buttonText;
    return section.secondaryButtonText;
  }
  function startDrag(event, type) {
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = type;
    lastPointRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (type !== "image") setLayerKey(type);
  }
  function moveDrag(event) {
    if (!dragRef.current || !lastPointRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - lastPointRef.current.x;
    const dy = event.clientY - lastPointRef.current.y;
    lastPointRef.current = { x: event.clientX, y: event.clientY };
    if (dragRef.current === "image") {
      const factor = 1 / Math.max(previewScale, 0.01);
      updateImage({
        x: Math.round(clamp(imageSettings.x - (dx * factor / design.width) * 100, 0, 100)),
        y: Math.round(clamp(imageSettings.y - (dy * factor / design.height) * 100, 0, 100)),
      });
    } else {
      const key = dragRef.current;
      const current = readLayer(section.copyLayout, key);
      updateLayer(key, {
        x: Math.round(clamp(current.x + (dx / Math.max(rect.width, 1)) * 100, 0, 100)),
        y: Math.round(clamp(current.y + (dy / Math.max(rect.height, 1)) * 100, 0, 100)),
      });
    }
  }
  function stopDrag() { dragRef.current = null; lastPointRef.current = null; }

  const imageFilter = `brightness(${imageSettings.brightness}%) contrast(${imageSettings.contrast}%) saturate(${imageSettings.saturation}%) blur(${imageSettings.blur}px)`;
  const buttonStyle = (key) => key === "button"
    ? (["hero", "collaborations"].includes(section.key) ? "#fbbf24" : ["uthy", "alomziee"].includes(section.key) ? "#fff" : "rgba(255,255,255,.08)")
    : "rgba(0,0,0,.35)";

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111]">
      <div className="border-b border-white/10 px-4 py-4 sm:px-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400">01 · Visual builder</p>
        <h2 className="mt-1 text-lg font-semibold">Homepage mini-studio</h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">Edit the image, overlay, text and buttons together. The preview is a scaled composition of the selected section. Save Changes publishes the settings.</p>
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <label className="block text-xs text-neutral-400">Homepage section
            <select value={getSectionId(section)} onChange={(event) => { setSectionId(event.target.value); setLayerKey("title"); }} className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white">
              {sections.map((item) => <option key={getSectionId(item)} value={getSectionId(item)}>{item.title || item.key}</option>)}
            </select>
          </label>
          <div className="flex gap-2 rounded-lg border border-white/10 bg-black p-1">
            {["desktop", "mobile"].map((mode) => <button key={mode} type="button" onClick={() => setDevice(mode)} className={`flex-1 rounded-md px-3 py-2 text-xs capitalize ${device === mode ? "bg-white text-black" : "text-neutral-400"}`}>{mode}</button>)}
          </div>
          <div>
            <p className="mb-2 text-xs text-neutral-400">Select an editable layer</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              <button type="button" onClick={() => setLayerKey("image")} className={`rounded-lg border px-3 py-2.5 text-left text-xs ${layerKey === "image" ? "border-amber-400/60 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black/40 text-neutral-400"}`}>Background photo</button>
              {availableLayers.map((item) => <button key={item.key} type="button" onClick={() => setLayerKey(item.key)} className={`rounded-lg border px-3 py-2.5 text-left text-xs ${layerKey === item.key ? "border-amber-400/60 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black/40 text-neutral-400"}`}>{item.label}</button>)}
            </div>
          </div>
          {layerKey === "image" ? (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3">
              <p className="text-xs font-semibold text-white">Photo controls · {device}</p>
              <p className="mt-1 text-[10px] text-neutral-500">Select the photo layer, then drag directly on the preview to reposition its focal point.</p>
              {!hasImage && <p className="mt-2 text-xs text-amber-300">Upload a section image first in Section Content.</p>}
              <label className="mt-3 block text-xs text-neutral-400">Zoom · {imageSettings.zoom.toFixed(2)}×
                <input type="range" min="1" max="2.5" step="0.01" value={imageSettings.zoom} onChange={(e) => updateImage({ zoom: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="mt-3 block text-xs text-neutral-400">Image fit
                <select value={imageSettings.fit} onChange={(e) => updateImage({ fit: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-neutral-950 px-3 py-2 text-sm text-white"><option value="cover">Fill section (cover)</option><option value="contain">Show full image (contain)</option></select>
              </label>
              {[
                ["brightness", "Brightness", 40, 160, 1, "%"],
                ["contrast", "Contrast", 40, 160, 1, "%"],
                ["saturation", "Saturation", 0, 180, 1, "%"],
                ["opacity", "Image opacity", 20, 100, 1, "%"],
                ["blur", "Blur", 0, 12, 1, "px"],
                ["overlayOpacity", "Overlay strength", 0, 100, 1, "%"],
              ].map(([key, label, min, max, step, unit]) => (
                <label key={key} className="mt-3 block text-xs text-neutral-400">{label} · {imageSettings[key]}{unit}
                  <input type="range" min={min} max={max} step={step} value={imageSettings[key]} onChange={(e) => updateImage({ [key]: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
                </label>
              ))}
              <button type="button" onClick={() => updateImage(IMAGE_DEFAULTS)} className="mt-3 w-full rounded-lg border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/5">Reset photo adjustments</button>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3">
              <p className="text-xs font-semibold text-white">Text layer controls</p>
              <p className="mt-1 text-[10px] text-neutral-500">Drag the selected text on the mini-homepage or use the fine controls.</p>
              <label className="mt-3 block text-xs text-neutral-400">Horizontal · {selected.x}%
                <input type="range" min="0" max="100" value={selected.x} onChange={(e) => updateLayer(layerKey, { x: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="mt-3 block text-xs text-neutral-400">Vertical · {selected.y}%
                <input type="range" min="0" max="100" value={selected.y} onChange={(e) => updateLayer(layerKey, { y: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="mt-3 block text-xs text-neutral-400">Text colour
                <input type="color" value={selected.color} onChange={(e) => updateLayer(layerKey, { color: e.target.value })} className="mt-2 h-9 w-full rounded-lg border border-white/10 bg-neutral-950 p-1" />
              </label>
              <label className="mt-3 block text-xs text-neutral-400">Text size · {selected.fontSize}px
                <input type="range" min="8" max="96" value={selected.fontSize} onChange={(e) => updateLayer(layerKey, { fontSize: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="mt-3 block text-xs text-neutral-400">Text alignment
                <select value={selected.align} onChange={(e) => updateLayer(layerKey, { align: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-neutral-950 px-3 py-2 text-sm text-white"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
              </label>
            </div>
          )}
        </aside>
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2 text-[10px] text-neutral-500"><span>Mini-homepage preview · {device} · {design.width} × {design.height}</span><span>Drag selected layer to position</span></div>
          <div ref={previewRef} className="relative mx-auto flex w-full justify-center overflow-hidden rounded-xl bg-black/40 p-2">
            <div className="relative overflow-hidden rounded-xl border border-white/15 touch-none shadow-2xl" style={{ width: design.width * previewScale, height: design.height * previewScale }}>
              <div className="absolute left-0 top-0 overflow-hidden touch-none" style={{ width: design.width, height: design.height, transform: `scale(${previewScale})`, transformOrigin: "top left", backgroundColor: "#070707" }} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
                {hasImage && <img src={section.image} alt="" draggable="false" onPointerDown={layerKey === "image" ? (e) => startDrag(e, "image") : undefined} className={`absolute inset-0 h-full w-full select-none ${layerKey === "image" ? "cursor-move" : "pointer-events-none"}`} style={{ objectFit: imageSettings.fit, objectPosition: `${imageSettings.x}% ${imageSettings.y}%`, transform: `scale(${imageSettings.zoom})`, filter: imageFilter, opacity: imageSettings.opacity / 100 }} />}
                {!hasImage && <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,#34302a,transparent_45%),linear-gradient(135deg,#171717,#050505)]" />}
                {sectionOverlay !== "none" && <div className="pointer-events-none absolute inset-0" style={{ background: sectionOverlay, opacity: imageSettings.overlayOpacity / 100 }} />}
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/20 to-transparent" />
                {availableLayers.map((item) => {
                  const pos = readLayer(layout, item.key);
                  const active = layerKey === item.key;
                  const isButton = item.key === "button" || item.key === "secondaryButton";
                  return <button key={item.key} type="button" onPointerDown={(e) => startDrag(e, item.key)} className={`absolute max-w-[82%] cursor-move touch-none break-words ${active ? "z-20 outline outline-1 outline-dashed outline-amber-300 outline-offset-4" : "z-10"}`} style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: "translate(-8%, -20%)", color: pos.color, fontSize: `${pos.fontSize}px`, textAlign: pos.align, fontWeight: item.key === "title" ? 500 : 400, lineHeight: item.key === "title" ? 1.05 : 1.4, background: isButton ? buttonStyle(item.key) : "transparent", border: isButton ? "1px solid rgba(255,255,255,.45)" : "none", borderRadius: isButton ? 999 : 0, padding: isButton ? "14px 32px" : 0 }}>{layerText(item.key) || item.sample}</button>;
                })}
                {layerKey === "image" && <div className="pointer-events-none absolute inset-3 z-30 rounded-lg border border-dashed border-amber-300/80"><span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-xs text-amber-200">PHOTO LAYER · DRAG TO REPOSITION</span></div>}
              </div>
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-neutral-600">This is a lightweight section composition preview, not a second live storefront. It uses your saved copy, image and layout settings without loading product rails or another homepage.</p>
        </div>
      </div>
    </section>
  );
}
