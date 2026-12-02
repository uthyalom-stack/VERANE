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
const readLayer = (layout, key) => ({ ...DEFAULTS[key], ...(layout?.[key] || {}) });
const getSectionId = (section) => String(section?.key || section?.id || "");
const POSITIONED_SECTIONS = new Set(["hero", "uthy", "alomziee", "collaborations", "story"]);
const IMAGE_GUIDES = {
  hero: { desktop: "1920 × 1080 px", mobile: "1080 × 1440 px", ratio: "16:9 desktop · 3:4 mobile" },
  uthy: { desktop: "1920 × 1100 px", mobile: "1080 × 1350 px", ratio: "16:9-ish desktop · 4:5 mobile" },
  alomziee: { desktop: "1920 × 1100 px", mobile: "1080 × 1350 px", ratio: "16:9-ish desktop · 4:5 mobile" },
  collaborations: { desktop: "1920 × 1080 px", mobile: "1080 × 1350 px", ratio: "16:9 desktop · 4:5 mobile" },
  story: { desktop: "1920 × 1080 px", mobile: "1080 × 1350 px", ratio: "16:9 desktop · 4:5 mobile" },
};

export default function HomepageVisualEditor({ sections = [], onChange, onUploadImage, onReorder }) {
  const [sectionId, setSectionId] = useState("");
  const [layerKey, setLayerKey] = useState("title");
  const [device, setDevice] = useState("desktop");
  const [fullscreen, setFullscreen] = useState(false);
  const [zoomMode, setZoomMode] = useState("fit");
  const previewRef = useRef(null);
  const [previewScale, setPreviewScale] = useState(0.4);
  const dragRef = useRef(null);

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
      if (zoomMode === "actual") {
        setPreviewScale(1);
        return;
      }
      const availableWidth = Math.max(1, node.clientWidth - 24);
      const availableHeight = Math.max(1, node.clientHeight - 24);
      // Fit the complete section artboard into the available workspace. Unlike
      // the old fixed thumbnail, this can scale up as well as down.
      setPreviewScale(Math.min(availableWidth / design.width, availableHeight / design.height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [design, zoomMode, fullscreen]);

  useEffect(() => {
    if (!sections.length) { setSectionId(""); return; }
    if (!sections.some((item) => getSectionId(item) === sectionId)) {
      setSectionId(getSectionId(sections[0]));
    }
  }, [sections, sectionId]);

  const section = sections.find((item) => getSectionId(item) === sectionId) || sections[0];
  const layout = section?.copyLayout || {};
  const canPositionCopy = POSITIONED_SECTIONS.has(sectionKey);
  const imageGuide = IMAGE_GUIDES[sectionKey] || null;
  const availableLayers = useMemo(() => {
    if (!POSITIONED_SECTIONS.has(section?.key)) return [];
    return LAYERS.filter(({ key }) => {
    if (key === "subtitle") return Boolean(section?.subtitle);
    if (key === "title") return Boolean(section?.title);
    if (key === "description") return Boolean(section?.description);
    if (key === "button") return Boolean(section?.buttonText);
    return Boolean(section?.secondaryButtonText);
    });
  }, [section]);
  useEffect(() => {
    if (availableLayers.length && !availableLayers.some((item) => item.key === layerKey)) {
      setLayerKey(availableLayers[0].key);
    }
  }, [availableLayers, layerKey]);

  const selected = readLayer(layout, layerKey);
  const imageLayout = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100, ...(layout?.image?.[device] || {}) };
  function updateLayer(key, patch) {
    if (!section) return;
    const next = { ...(section.copyLayout || {}), [key]: { ...readLayer(section.copyLayout, key), ...patch } };
    onChange(section.id || section.key, "copyLayout", next);
  }
  function updateImage(patch) {
    if (!section) return;
    const next = {
      ...(section.copyLayout || {}),
      image: {
        ...(section.copyLayout?.image || {}),
        [device]: { ...imageLayout, ...patch },
      },
    };
    onChange(section.id || section.key, "copyLayout", next);
  }
  function moveSection(direction) {
    if (!onReorder || !section) return;
    const index = sections.findIndex((item) => getSectionId(item) === getSectionId(section));
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= sections.length) return;
    const ordered = [...sections];
    [ordered[index], ordered[nextIndex]] = [ordered[nextIndex], ordered[index]];
    onReorder(ordered.map((item, sortOrder) => ({ ...item, sortOrder })));
  }
  function updatePosition(event) {
    if (!dragRef.current || !section) return;
    const rect = event.currentTarget.getBoundingClientRect();
    updateLayer(dragRef.current, {
      x: Math.round(Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100))),
      y: Math.round(Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100))),
    });
  }
  function layerText(key) {
    if (key === "subtitle") return section.subtitle;
    if (key === "title") return section.title;
    if (key === "description") return section.description;
    if (key === "button") return section.buttonText;
    return section.secondaryButtonText;
  }
  if (!section) return null;

  const sectionOverlay = { hero: "linear-gradient(to bottom,rgba(0,0,0,.8),rgba(0,0,0,.5),#070707),linear-gradient(to right,rgba(0,0,0,.9),rgba(0,0,0,.3),transparent)", uthy: "linear-gradient(to right,#000,rgba(0,0,0,.75),transparent)", alomziee: "linear-gradient(to right,#000,rgba(0,0,0,.75),transparent)", collaborations: "linear-gradient(to right,#000,rgba(0,0,0,.85),transparent)", story: "linear-gradient(rgba(0,0,0,.75),rgba(0,0,0,.75))" }[section.key] || "none";

  return (
    <section className={`${fullscreen ? "fixed inset-0 z-[150] flex flex-col rounded-none" : "overflow-hidden rounded-2xl"} border border-white/10 bg-[#111] text-white`}>
      <div className="border-b border-white/10 px-4 py-4 sm:px-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400">01 · Visual builder</p>
        <h2 className="mt-1 text-lg font-semibold">Homepage section editor</h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">Work on the complete section at its real desktop or mobile proportions. Fit it to the workspace or inspect it at 100% size.</p>
      </div>
      <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <label className="block text-xs text-neutral-400">Choose a homepage section
            <select value={getSectionId(section)} onChange={(event) => { setSectionId(event.target.value); setLayerKey("title"); }} className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white">
              {sections.map((item) => <option key={getSectionId(item)} value={getSectionId(item)}>{item.title || item.key}</option>)}
            </select>
          </label>
          <div>
            <p className="mb-2 text-xs text-neutral-400">Select an element</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              {availableLayers.map((item) => <button key={item.key} type="button" onClick={() => setLayerKey(item.key)} className={`rounded-lg border px-3 py-2.5 text-left text-xs ${layerKey === item.key ? "border-amber-400/60 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black/40 text-neutral-400"}`}>{item.label}</button>)}
              {!availableLayers.length && <p className="text-xs text-neutral-500">Add a heading or text in Section Content to make it editable here.</p>}
            </div>
          </div>
          <div className="flex gap-2 rounded-lg border border-white/10 bg-black p-1">
            {["desktop", "mobile"].map((mode) => <button key={mode} type="button" onClick={() => setDevice(mode)} className={`flex-1 rounded-md px-3 py-2 text-xs capitalize ${device === mode ? "bg-white text-black" : "text-neutral-400"}`}>{mode}</button>)}
          </div>
        </aside>
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-500">
            <span>Full section · {device} · {design.width} × {design.height}px</span>
            <div className="flex flex-wrap gap-1">
              <button type="button" onClick={() => setZoomMode("fit")} className={`rounded-md px-3 py-1.5 ${zoomMode === "fit" ? "bg-white text-black" : "bg-black text-neutral-400"}`}>Fit</button>
              <button type="button" onClick={() => setZoomMode("actual")} className={`rounded-md px-3 py-1.5 ${zoomMode === "actual" ? "bg-white text-black" : "bg-black text-neutral-400"}`}>100%</button>
              <button type="button" onClick={() => setFullscreen((value) => !value)} className="rounded-md bg-black px-3 py-1.5 text-neutral-300">{fullscreen ? "Exit full screen" : "Expand editor"}</button>
            </div>
          </div>
          <div ref={previewRef} className="relative mx-auto flex w-full items-center justify-center overflow-auto rounded-xl bg-[#080808]" style={{ height: fullscreen ? "calc(100dvh - 230px)" : "min(68vh, 680px)", minHeight: fullscreen ? 300 : 360 }}>
            <div className="relative overflow-hidden rounded-xl border border-white/15 touch-none shadow-2xl" style={{ width: design.width * previewScale, height: design.height * previewScale, flex: "0 0 auto" }}>
              <div className="absolute left-0 top-0 overflow-hidden touch-none" style={{ width: design.width, height: design.height, transform: `scale(${previewScale})`, transformOrigin: "top left", backgroundColor: "#070707" }} onPointerMove={updatePosition} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }}>
            {(device === "mobile" ? (section.mobileImage || section.image) : section.image) ? <img src={device === "mobile" ? (section.mobileImage || section.image) : section.image} alt="" draggable="false" className="pointer-events-none absolute inset-0 h-full w-full" style={{ objectFit: imageLayout.fit, objectPosition: `${imageLayout.x}% ${imageLayout.y}%`, transform: `scale(${imageLayout.zoom})`, filter: `brightness(${imageLayout.brightness}%) contrast(${imageLayout.contrast}%) saturate(${imageLayout.saturation}%) blur(${imageLayout.blur}px)`, opacity: imageLayout.opacity / 100 }} /> : <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "radial-gradient(ellipse at 78% 25%,rgba(174,130,72,.38),transparent 42%),linear-gradient(125deg,#302315,#100d09)" }} />}
            <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: sectionOverlay === "none" ? "none" : sectionOverlay, opacity: imageLayout.overlayOpacity / 100 }} />
            {availableLayers.map((item) => {
              const pos = readLayer(layout, item.key);
              const active = layerKey === item.key;
              const isButton = item.key === "button" || item.key === "secondaryButton";
              return <button key={item.key} type="button" onPointerDown={(event) => { event.preventDefault(); setLayerKey(item.key); dragRef.current = item.key; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={() => { dragRef.current = null; }} className={`absolute max-w-[82%] cursor-move touch-none break-words ${active ? "z-20 outline outline-1 outline-dashed outline-amber-300 outline-offset-4" : "z-10"}`} style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: "translate(-8%, -20%)", color: pos.color, fontSize: `${pos.fontSize}px`, textAlign: pos.align, fontWeight: item.key === "title" ? 500 : 400, lineHeight: item.key === "title" ? 1.05 : 1.4, background: item.key === "button" ? (["hero", "collaborations"].includes(section.key) ? "#fbbf24" : ["uthy", "alomziee"].includes(section.key) ? "#ffffff" : "rgba(255,255,255,.08)") : item.key === "secondaryButton" ? "rgba(0,0,0,.35)" : "transparent", border: isButton ? "1px solid rgba(255,255,255,.45)" : "none", borderRadius: isButton ? 999 : 0, padding: isButton ? "14px 32px" : 0 }}>{layerText(item.key) || item.sample}</button>;
            })}
              </div>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => moveSection(-1)} className="rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-xs text-neutral-300">Move section up</button>
            <button type="button" onClick={() => moveSection(1)} className="rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-xs text-neutral-300">Move section down</button>
          </div>
          {imageGuide ? <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-black/40 p-3">
            <div>
              <p className="text-xs font-semibold text-neutral-200">Background image specifications</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-400">Prepare a separate image for each screen size. The storefront will automatically use the matching file; it will not stretch a desktop image into the mobile layout.</p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-white/[0.04] p-2"><span className="block text-neutral-500">Desktop</span><strong className="mt-1 block text-neutral-200">{imageGuide.desktop}</strong></div>
                <div className="rounded-lg bg-white/[0.04] p-2"><span className="block text-neutral-500">Mobile</span><strong className="mt-1 block text-neutral-200">{imageGuide.mobile}</strong></div>
              </div>
              <p className="mt-2 text-[10px] text-neutral-500">Recommended proportions: {imageGuide.ratio}. Current upload target: {device === "desktop" ? "Desktop image" : "Mobile image"}.</p>
            </div>
            <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-white/15 px-3 py-3 text-xs text-neutral-300">Upload {device} image
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file && section) onUploadImage?.(section.id || section.key, device === "mobile" ? "mobileImage" : "image", file); event.target.value = ""; }} />
            </label>
            <label className="block text-xs text-neutral-400">Image horizontal position · {imageLayout.x}%<input type="range" min="0" max="100" value={imageLayout.x} onChange={(event) => updateImage({ x: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="block text-xs text-neutral-400">Image vertical position · {imageLayout.y}%<input type="range" min="0" max="100" value={imageLayout.y} onChange={(event) => updateImage({ y: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="block text-xs text-neutral-400">Image zoom · {imageLayout.zoom.toFixed(2)}×<input type="range" min="1" max="2.5" step="0.01" value={imageLayout.zoom} onChange={(event) => updateImage({ zoom: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="block text-xs text-neutral-400">Image fit<select value={imageLayout.fit} onChange={(event) => updateImage({ fit: event.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-neutral-950 px-3 py-2 text-sm text-white"><option value="cover">Fill section</option><option value="contain">Show full image</option></select></label>
            {[
              ["brightness", "Brightness", 40, 160, "%"],
              ["contrast", "Contrast", 40, 160, "%"],
              ["saturation", "Saturation", 0, 180, "%"],
              ["opacity", "Image opacity", 20, 100, "%"],
              ["blur", "Blur", 0, 12, "px"],
              ["overlayOpacity", "Overlay strength", 0, 100, "%"],
            ].map(([key, label, min, max, unit]) => <label key={key} className="block text-xs text-neutral-400">{label} · {imageLayout[key]}{unit}<input type="range" min={min} max={max} value={imageLayout[key]} onChange={(event) => updateImage({ [key]: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" /></label>)}
          </div> : <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3 text-xs leading-relaxed text-neutral-500">This section does not use a full-width background image. Its content and product imagery stay in their normal layout, so headings cannot overlap the product cards.</div>}
          {availableLayers.length > 0 && canPositionCopy && <div className="mt-3 grid gap-3 rounded-xl border border-white/10 bg-black/40 p-3 sm:grid-cols-2">
            <label className="text-xs text-neutral-400">Horizontal · {selected.x}%
              <input type="range" min="0" max="100" value={selected.x} onChange={(event) => updateLayer(layerKey, { x: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
            </label>
            <label className="text-xs text-neutral-400">Vertical · {selected.y}%
              <input type="range" min="0" max="100" value={selected.y} onChange={(event) => updateLayer(layerKey, { y: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
            </label>
            <label className="text-xs text-neutral-400">Text colour
              <input type="color" value={selected.color} onChange={(event) => updateLayer(layerKey, { color: event.target.value })} className="mt-2 h-9 w-full rounded-lg border border-white/10 bg-neutral-950 p-1" />
            </label>
            <label className="text-xs text-neutral-400">Text size · {selected.fontSize}px
              <input type="range" min="8" max="96" value={selected.fontSize} onChange={(event) => updateLayer(layerKey, { fontSize: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
            </label>
            <label className="text-xs text-neutral-400 sm:col-span-2">Text alignment
              <select value={selected.align} onChange={(event) => updateLayer(layerKey, { align: event.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-neutral-950 px-3 py-2 text-sm text-white"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
            </label>
          </div>}
        </div>
      </div>
    </section>
  );
}
