"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LAYERS = [
  ["image", "Background photo"],
  ["subtitle", "Subtitle"],
  ["title", "Heading"],
  ["description", "Description"],
  ["button", "Main button"],
  ["secondaryButton", "Second button"],
];
const DEFAULTS = {
  subtitle: { x: 8, y: 18, color: "#d0bd9d", fontSize: 12, align: "left" },
  title: { x: 8, y: 34, color: "#ffffff", fontSize: 72, align: "left" },
  description: { x: 8, y: 57, color: "#dedbd5", fontSize: 14, align: "left" },
  button: { x: 8, y: 78, color: "#111111", fontSize: 11, align: "left" },
  secondaryButton: { x: 42, y: 78, color: "#ffffff", fontSize: 11, align: "left" },
};
const IMAGE_DEFAULTS = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100 };
const getId = (section) => String(section?.key || section?.id || "");
const getUpdateId = (section) => String(section?.id || section?.key || "");
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

export default function HomepageVisualEditor({ sections = [], onChange, onSave, saving = false }) {
  const [sectionId, setSectionId] = useState("");
  const [layerKey, setLayerKey] = useState("title");
  const [device, setDevice] = useState("mobile");
  const [expanded, setExpanded] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [hostWidth, setHostWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(650);
  const frameRef = useRef(null);
  const previewHostRef = useRef(null);
  const section = sections.find((item) => getId(item) === sectionId) || sections[0];
  const sectionKey = getId(section);
  const viewportWidth = device === "desktop" ? 1440 : 390;
  const previewScale = Math.min(1, hostWidth > 0 ? hostWidth / viewportWidth : 1) * (previewZoom / 100);
  const layout = section?.copyLayout || {};
  const selected = { ...(DEFAULTS[layerKey] || {}), ...(layout[layerKey] || {}) };
  const image = { ...IMAGE_DEFAULTS, ...(layout.image?.[device] || {}) };
  const visibleLayers = useMemo(() => LAYERS.filter(([key]) => {
    if (key === "image") return Boolean(section?.image);
    if (key === "subtitle") return Boolean(section?.subtitle);
    if (key === "title") return Boolean(section?.title);
    if (key === "description") return Boolean(section?.description);
    if (key === "button") return Boolean(section?.buttonText);
    return Boolean(section?.secondaryButtonText);
  }), [section]);

  const sendState = useCallback(() => {
    const frame = frameRef.current;
    if (!frame?.contentWindow || !sections.length) return;
    frame.contentWindow.postMessage({
      type: "VERANE_EDITOR_STATE",
      sections,
      selectedSection: sectionKey,
      selectedLayer: layerKey,
      device,
    }, window.location.origin);
  }, [sections, sectionKey, layerKey, device]);

  useEffect(() => {
    const measure = () => {
      setHostWidth(previewHostRef.current?.clientWidth || 0);
      setFrameHeight(expanded ? Math.max(420, window.innerHeight - 145) : Math.max(420, Math.round(window.innerHeight * 0.76)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (previewHostRef.current) observer.observe(previewHostRef.current);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [expanded]);

  useEffect(() => {
    if (!sectionId && sections.length) setSectionId(getId(sections[0]));
  }, [sections, sectionId]);

  useEffect(() => {
    if (!visibleLayers.some(([key]) => key === layerKey)) {
      setLayerKey(visibleLayers.find(([key]) => key !== "image")?.[0] || "image");
    }
  }, [visibleLayers, layerKey]);

  useEffect(() => {
    sendState();
  }, [sendState]);

  useEffect(() => {
    function receive(event) {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.type === "VERANE_EDITOR_READY") { sendState(); return; }
      if (data.type === "VERANE_EDITOR_SELECT") {
        if (data.sectionKey) setSectionId(data.sectionKey);
        if (data.layerKey) setLayerKey(data.layerKey);
      }
      if (data.type === "VERANE_EDITOR_MOVE") {
        const target = sections.find((item) => getId(item) === data.sectionKey);
        if (!target) return;
        if (data.layerKey === "image") {
          const current = target.copyLayout || {};
          const images = current.image || {};
          onChange(getUpdateId(target), "copyLayout", {
            ...current,
            image: {
              ...images,
              [device]: { ...IMAGE_DEFAULTS, ...(images[device] || {}), x: data.x, y: data.y },
            },
          });
        } else {
          const current = target.copyLayout || {};
          const base = { ...(DEFAULTS[data.layerKey] || {}), ...(current[data.layerKey] || {}) };
          onChange(getUpdateId(target), "copyLayout", {
            ...current,
            [data.layerKey]: { ...base, x: data.x, y: data.y },
          });
        }
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [sections, onChange, device, sendState]);

  function updateLayer(key, patch) {
    onChange(getUpdateId(section), "copyLayout", {
      ...(section.copyLayout || {}),
      [key]: { ...(DEFAULTS[key] || {}), ...(section.copyLayout?.[key] || {}), ...patch },
    });
  }
  function updateImage(patch) {
    const current = section.copyLayout || {};
    onChange(getUpdateId(section), "copyLayout", {
      ...current,
      image: {
        ...(current.image || {}),
        [device]: { ...IMAGE_DEFAULTS, ...(current.image?.[device] || {}), ...patch },
      },
    });
  }

  const workspace = (
    <div className={expanded ? "fixed inset-0 z-[100] flex flex-col bg-[#080808] text-white" : "overflow-hidden rounded-2xl border border-white/10 bg-[#111] text-white"}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#101010] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-amber-400">Live homepage editor</p>
          <h2 className="mt-1 truncate text-base font-semibold sm:text-lg">Edit directly on the homepage</h2>
          <p className="mt-1 hidden text-xs text-neutral-500 sm:block">This is the real storefront preview, including its actual sections, images, typography and product rails. Changes update as you work.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/" target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/15 px-3 py-2 text-xs text-neutral-200">View storefront</a>
          <button type="button" onClick={onSave} disabled={saving} className="rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-black disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button>
          <button type="button" onClick={() => setShowControls((v) => !v)} className="rounded-full border border-white/15 px-3 py-2 text-xs text-neutral-200">{showControls ? "Hide controls" : "Show controls"}</button>
          <button type="button" onClick={() => setExpanded((v) => !v)} className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white">{expanded ? "Exit expanded view" : "Expand workspace"}</button>
        </div>
      </header>
      <div className={`grid min-h-0 flex-1 ${showControls ? "lg:grid-cols-[280px_minmax(0,1fr)]" : "grid-cols-1"}`}>
        {showControls && <aside className="max-h-[42vh] space-y-4 overflow-y-auto border-b border-white/10 bg-[#101010] p-3 lg:max-h-none lg:border-b-0 lg:border-r">
          <label className="block text-xs text-neutral-400">Section to edit
            <select value={sectionKey} onChange={(e) => setSectionId(e.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white">
              {sections.map((item) => <option key={getId(item)} value={getId(item)}>{item.title || item.key}</option>)}
            </select>
          </label>
          <div className="flex gap-2 rounded-xl border border-white/10 bg-black p-1">
            {["desktop", "mobile"].map((value) => <button key={value} type="button" onClick={() => setDevice(value)} className={`flex-1 rounded-lg py-2 text-xs capitalize ${device === value ? "bg-white text-black" : "text-neutral-400"}`}>{value}</button>)}
          </div>
          <div>
            <p className="mb-2 text-xs text-neutral-400">Choose what to move</p>
            <div className="grid grid-cols-2 gap-2">
              {visibleLayers.map(([key, label]) => <button key={key} type="button" onClick={() => setLayerKey(key)} className={`rounded-lg border px-3 py-3 text-left text-xs ${layerKey === key ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black text-neutral-400"}`}>{label}</button>)}
            </div>
          </div>
          {layerKey === "image" ? <div className="rounded-xl border border-white/10 bg-black/50 p-3">
            <p className="text-xs font-semibold">Photo appearance · {device}</p>
            <label className="mt-3 block text-xs text-neutral-400">Zoom · {image.zoom.toFixed(2)}×<input type="range" min="1" max="2.5" step="0.01" value={image.zoom} onChange={(e) => updateImage({ zoom: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="mt-3 block text-xs text-neutral-400">Fit<select value={image.fit} onChange={(e) => updateImage({ fit: e.target.value })} className="mt-2 w-full rounded-lg border border-white/10 bg-neutral-950 p-2 text-sm"><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
            {[
              ["brightness","Brightness",40,160,"%"],["contrast","Contrast",40,160,"%"],["saturation","Saturation",0,180,"%"],["opacity","Image opacity",20,100,"%"],["blur","Blur",0,12,"px"],["overlayOpacity","Overlay strength",0,100,"%"],
            ].map(([key,label,min,max,unit]) => <label key={key} className="mt-3 block text-xs text-neutral-400">{label} · {image[key]}{unit}<input type="range" min={min} max={max} value={image[key]} onChange={(e) => updateImage({ [key]: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>)}
            <button type="button" onClick={() => updateImage(IMAGE_DEFAULTS)} className="mt-3 w-full rounded-lg border border-white/10 p-2 text-xs">Reset photo</button>
          </div> : <div className="rounded-xl border border-white/10 bg-black/50 p-3">
            <p className="text-xs font-semibold">Selected text / button</p>
            <label className="mt-3 block text-xs text-neutral-400">Horizontal · {selected.x}%<input type="range" min="0" max="100" value={selected.x} onChange={(e) => updateLayer(layerKey, { x: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="mt-3 block text-xs text-neutral-400">Vertical · {selected.y}%<input type="range" min="0" max="100" value={selected.y} onChange={(e) => updateLayer(layerKey, { y: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="mt-3 block text-xs text-neutral-400">Colour<input type="color" value={selected.color || "#ffffff"} onChange={(e) => updateLayer(layerKey, { color: e.target.value })} className="mt-2 h-10 w-full rounded-lg bg-black" /></label>
            <label className="mt-3 block text-xs text-neutral-400">Size · {selected.fontSize}px<input type="range" min="8" max="144" value={selected.fontSize} onChange={(e) => updateLayer(layerKey, { fontSize: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="mt-3 block text-xs text-neutral-400">Alignment<select value={selected.align} onChange={(e) => updateLayer(layerKey, { align: e.target.value })} className="mt-2 w-full rounded-lg border border-white/10 bg-neutral-950 p-2 text-sm"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
          </div>}
          <p className="text-[10px] leading-relaxed text-neutral-600">Changes are a live draft until you press the main Save Changes button. The preview itself is the actual homepage, not a drawing of it.</p>
        </aside>}
        <div className="flex min-h-[55vh] min-w-0 flex-col bg-[#050505]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <div className="text-[10px] text-neutral-400">Live storefront · {device} · {section?.title || sectionKey}</div>
            <div className="flex items-center gap-2">
              <label className="text-[10px] text-neutral-500">Preview zoom</label>
              <input aria-label="Preview zoom" type="range" min="50" max="350" step="5" value={previewZoom} onChange={(e) => setPreviewZoom(Number(e.target.value))} className="w-24 accent-amber-400" />
              <span className="w-9 text-right text-[10px] tabular-nums text-neutral-400">{previewZoom}%</span>
              <button type="button" onClick={sendState} className="rounded-full border border-white/15 px-3 py-1.5 text-[10px] text-neutral-300">Refresh preview</button>
            </div>
          </div>
          <div ref={previewHostRef} className="min-h-0 flex-1 overflow-auto p-2 sm:p-3">
            <div className="mx-auto origin-top-left" style={{ position: "relative", width: `${viewportWidth * previewScale}px`, height: `${frameHeight * previewScale}px` }}>
              <iframe
                ref={frameRef}
                title="Live VÉRANE homepage editing preview"
                src="/?homepageEditorPreview=1"
                onLoad={sendState}
                className="absolute left-0 top-0 border-0 bg-[#070707]"
                style={{ width: `${viewportWidth}px`, height: `${frameHeight}px`, transform: `scale(${previewScale})`, transformOrigin: "top left" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return workspace;
}
