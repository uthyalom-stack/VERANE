"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const TEXT_FIELDS = {
  subtitle: ["subtitle", "Subtitle"],
  title: ["title", "Heading"],
  description: ["description", "Description"],
  button: ["buttonText", "Button label"],
  secondaryButton: ["secondaryButtonText", "Second button label"],
};
const BASE_STYLE = {
  subtitle: { color: "#d0bd9d", fontSize: 12, align: "left", fontWeight: "600" },
  title: { color: "#ffffff", fontSize: 72, align: "left", fontWeight: "400" },
  description: { color: "#dedbd5", fontSize: 16, align: "left", fontWeight: "400" },
  button: { color: "#111111", fontSize: 12, align: "left", fontWeight: "700", backgroundColor: "#fbbf24", borderRadius: 999 },
  secondaryButton: { color: "#ffffff", fontSize: 12, align: "left", fontWeight: "700", backgroundColor: "transparent", borderRadius: 999 },
};
const IMAGE_BASE = { x: 50, y: 50, zoom: 1, fit: "cover", brightness: 100, contrast: 100, saturation: 100, opacity: 100, blur: 0, overlayOpacity: 100 };
const idOf = (section) => String(section?.key || section?.id || "");
const updateIdOf = (section) => String(section?.id || section?.key || "");
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

export default function HomepageVisualEditor({ sections = [], onChange, onReorder, onUploadImage, onSave, saving = false }) {
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedLayer, setSelectedLayer] = useState("title");
  const [device, setDevice] = useState("desktop");
  const [fullscreen, setFullscreen] = useState(false);
  const [showPanel, setShowPanel] = useState(true);
  const [bridgeReady, setBridgeReady] = useState(false);
  const frameRef = useRef(null);
  const hostRef = useRef(null);
  const [hostWidth, setHostWidth] = useState(0);
  const section = sections.find((item) => idOf(item) === selectedSection) || sections[0];
  const sectionKey = String(section?.key || section?.id || "");
  const activeLayer = selectedLayer === "image" ? "image" : selectedLayer;
  const style = { ...(BASE_STYLE[activeLayer] || {}), ...(section?.copyLayout?.[activeLayer] || {}) };
  const image = { ...IMAGE_BASE, ...(section?.copyLayout?.image?.[device] || {}) };
  const viewportWidth = device === "desktop" ? 1440 : 390;
  const scale = Math.min(1, hostWidth > 0 ? hostWidth / viewportWidth : 1);
  const availableLayers = useMemo(() => {
    if (!section) return [];
    return [
      ["subtitle", "Subtitle", section.subtitle],
      ["title", "Heading", section.title],
      ["description", "Description", section.description],
      ["button", "Main button", section.buttonText],
      ["secondaryButton", "Second button", section.secondaryButtonText],
      ["image", "Background image", section.image],
    ].filter((item) => item[2]);
  }, [section]);

  const sendState = useCallback(() => {
    const frame = frameRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.postMessage({
      type: "VERANE_EDITOR_STATE",
      sections,
      selectedSection: sectionKey,
      selectedLayer,
      device,
    }, window.location.origin);
  }, [sections, sectionKey, selectedLayer, device]);

  useEffect(() => {
    if (!selectedSection && sections.length) setSelectedSection(idOf(sections[0]));
  }, [sections, selectedSection]);

  useEffect(() => {
    const measure = () => setHostWidth(hostRef.current?.clientWidth || 0);
    measure();
    const observer = new ResizeObserver(measure);
    if (hostRef.current) observer.observe(hostRef.current);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [fullscreen, showPanel]);

  useEffect(() => { sendState(); }, [sendState]);

  useEffect(() => {
    const receive = (event) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data || {};
      if (data.type === "VERANE_EDITOR_READY") { setBridgeReady(true); sendState(); }
      if (data.type === "VERANE_EDITOR_SELECT") {
        if (data.sectionKey) setSelectedSection(data.sectionKey);
        if (data.layerKey) setSelectedLayer(data.layerKey);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [sendState]);

  function patchSection(field, value) {
    if (section) onChange(updateIdOf(section), field, value);
  }
  function patchStyle(patch) {
    if (!section) return;
    patchSection("copyLayout", {
      ...(section.copyLayout || {}),
      [activeLayer]: { ...(BASE_STYLE[activeLayer] || {}), ...(section.copyLayout?.[activeLayer] || {}), ...patch },
    });
  }
  function patchImage(patch) {
    if (!section) return;
    patchSection("copyLayout", {
      ...(section.copyLayout || {}),
      image: {
        ...(section.copyLayout?.image || {}),
        [device]: { ...IMAGE_BASE, ...(section.copyLayout?.image?.[device] || {}), ...patch },
      },
    });
  }
  function moveSection(direction) {
    const index = sections.findIndex((item) => idOf(item) === idOf(section));
    const next = index + direction;
    if (index < 0 || next < 0 || next >= sections.length) return;
    const ordered = [...sections];
    [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
    onReorder?.(ordered.map((item, sortOrder) => ({ ...item, sortOrder })));
  }
  function chooseLayer(key) { setSelectedLayer(key); }

  const editor = (
    <section className={fullscreen ? "fixed inset-0 z-[120] flex flex-col bg-[#080808] text-white" : "my-6 overflow-hidden rounded-3xl border border-white/10 bg-[#090909] text-white shadow-2xl"}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#101010] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.24em] text-amber-400">VÉRANE · Visual homepage editor</p>
          <h2 className="mt-1 text-base font-semibold sm:text-lg">Select anything on your homepage to edit it</h2>
          <p className="mt-1 hidden text-xs text-neutral-500 sm:block">The live storefront components are shown here. Select text, buttons or images directly in the preview.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-2 text-[10px] ${bridgeReady ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5 text-neutral-500"}`}>{bridgeReady ? "Preview connected" : "Connecting preview…"}</span>
          <button type="button" onClick={() => setShowPanel((v) => !v)} className="rounded-full border border-white/15 px-3 py-2 text-xs">{showPanel ? "Hide settings" : "Show settings"}</button>
          <button type="button" onClick={() => setFullscreen((v) => !v)} className="rounded-full border border-white/15 px-3 py-2 text-xs">{fullscreen ? "Exit full screen" : "Full screen"}</button>
          <button type="button" onClick={onSave} disabled={saving} className="rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-black disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </header>
      <div className={`grid min-h-0 flex-1 ${showPanel ? "lg:grid-cols-[minmax(0,1fr)_330px]" : "grid-cols-1"}`}>
        <div className="flex min-h-[68vh] min-w-0 flex-col bg-[#050505]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Live homepage
              <span className="text-neutral-700">/</span>
              <span className="max-w-[180px] truncate">{section?.title || sectionKey || "Homepage"}</span>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black p-1">
              {["desktop", "mobile"].map((value) => <button key={value} type="button" onClick={() => setDevice(value)} className={`rounded-full px-3 py-1.5 text-[10px] capitalize ${device === value ? "bg-white text-black" : "text-neutral-400"}`}>{value}</button>)}
            </div>
          </div>
          <div ref={hostRef} className="min-h-0 flex-1 overflow-auto p-2 sm:p-4">
            <div className="mx-auto origin-top-left" style={{ width: viewportWidth * scale, height: (device === "desktop" ? 2600 : 3200) * scale }}>
              <iframe
                key={device}
                ref={frameRef}
                title="Actual VÉRANE homepage editor"
                src="/?homepageEditorPreview=1"
                onLoad={() => { setBridgeReady(false); window.setTimeout(sendState, 150); }}
                className="block border-0 bg-[#070707]"
                style={{ width: viewportWidth, height: device === "desktop" ? 2600 : 3200, transform: `scale(${scale})`, transformOrigin: "top left" }}
              />
            </div>
          </div>
        </div>
        {showPanel && <aside className="max-h-[48vh] space-y-4 overflow-y-auto border-t border-white/10 bg-[#101010] p-4 lg:max-h-none lg:border-l lg:border-t-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-neutral-500">Selected item</p>
            <h3 className="mt-1 text-lg font-semibold">{activeLayer === "image" ? "Background image" : (BASE_STYLE[activeLayer] ? ({ subtitle: "Subtitle", title: "Heading", description: "Description", button: "Main button", secondaryButton: "Second button" }[activeLayer]) : "Homepage section")}</h3>
            <p className="mt-1 text-xs text-neutral-500">Section: {section?.title || sectionKey || "—"}</p>
          </div>
          <div className="space-y-2">
            <label className="block text-xs text-neutral-400">Homepage section
              <select value={sectionKey} onChange={(e) => setSelectedSection(e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white">
                {sections.map((item) => <option key={idOf(item)} value={item.key || item.id}>{item.title || item.key}</option>)}
              </select>
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => moveSection(-1)} className="flex-1 rounded-xl border border-white/10 bg-black py-2.5 text-xs">↑ Move section up</button>
              <button type="button" onClick={() => moveSection(1)} className="flex-1 rounded-xl border border-white/10 bg-black py-2.5 text-xs">↓ Move section down</button>
            </div>
            <button type="button" onClick={() => patchSection("enabled", section?.enabled === false)} className="w-full rounded-xl border border-white/10 bg-black py-2.5 text-xs">{section?.enabled === false ? "Show this section" : "Hide this section"}</button>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-neutral-300">Click an item on the homepage</p>
            <div className="grid grid-cols-2 gap-2">
              {availableLayers.map(([key, label]) => <button key={key} type="button" onClick={() => chooseLayer(key)} className={`rounded-xl border px-3 py-3 text-left text-xs ${selectedLayer === key ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black text-neutral-400"}`}>{label}</button>)}
            </div>
          </div>
          {activeLayer === "image" ? <div className="space-y-3 rounded-2xl border border-white/10 bg-black/50 p-3">
            <p className="text-xs font-semibold">Image appearance · {device}</p>
            <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/15 bg-neutral-950 px-3 py-3 text-xs text-neutral-300 hover:border-amber-400/50">
              Replace homepage image
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file && section) onUploadImage?.(updateIdOf(section), "image", file); event.target.value = ""; }} />
            </label>
            {[
              ["x","Horizontal position",0,100,"%"],["y","Vertical position",0,100,"%"],["zoom","Zoom",1,2.5,"×"],["brightness","Brightness",40,160,"%"],["contrast","Contrast",40,160,"%"],["saturation","Saturation",0,180,"%"],["opacity","Image opacity",20,100,"%"],["blur","Blur",0,12,"px"],["overlayOpacity","Overlay strength",0,100,"%"],
            ].map(([key,label,min,max,unit]) => <label key={key} className="block text-xs text-neutral-400">{label} · {image[key]}{unit}<input type="range" min={min} max={max} step={key === "zoom" ? .01 : 1} value={image[key]} onChange={(e) => patchImage({ [key]: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>)}
            <label className="block text-xs text-neutral-400">Image fit<select value={image.fit} onChange={(e) => patchImage({ fit: e.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-neutral-950 p-2 text-sm"><option value="cover">Cover</option><option value="contain">Contain</option></select></label>
          </div> : <div className="space-y-3 rounded-2xl border border-white/10 bg-black/50 p-3">
            <p className="text-xs font-semibold">Content and appearance</p>
            {TEXT_FIELDS[activeLayer] && <label className="block text-xs text-neutral-400">{TEXT_FIELDS[activeLayer][1]}
              {activeLayer === "description" ? <textarea rows={4} value={section?.[TEXT_FIELDS[activeLayer][0]] || ""} onChange={(e) => patchSection(TEXT_FIELDS[activeLayer][0], e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-neutral-950 px-3 py-3 text-sm text-white" /> : <input value={section?.[TEXT_FIELDS[activeLayer][0]] || ""} onChange={(e) => patchSection(TEXT_FIELDS[activeLayer][0], e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-neutral-950 px-3 py-3 text-sm text-white" />}
            </label>}
            {activeLayer === "button" && <label className="block text-xs text-neutral-400">Button destination<input value={section?.buttonLink || ""} onChange={(e) => patchSection("buttonLink", e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-neutral-950 px-3 py-3 text-sm text-white" /></label>}
            {activeLayer === "secondaryButton" && <label className="block text-xs text-neutral-400">Button destination<input value={section?.secondaryButtonLink || ""} onChange={(e) => patchSection("secondaryButtonLink", e.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-neutral-950 px-3 py-3 text-sm text-white" /></label>}
            <label className="block text-xs text-neutral-400">Text colour<input type="color" value={style.color || "#ffffff"} onChange={(e) => patchStyle({ color: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg bg-neutral-950" /></label>
            <label className="block text-xs text-neutral-400">Text size · {style.fontSize}px<input type="range" min="8" max="144" value={style.fontSize || 16} onChange={(e) => patchStyle({ fontSize: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            <label className="block text-xs text-neutral-400">Alignment<select value={style.align || "left"} onChange={(e) => patchStyle({ align: e.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-neutral-950 p-2.5 text-sm"><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
            <label className="block text-xs text-neutral-400">Font weight<select value={style.fontWeight || "400"} onChange={(e) => patchStyle({ fontWeight: e.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-neutral-950 p-2.5 text-sm"><option value="300">Light</option><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semi-bold</option><option value="700">Bold</option><option value="800">Extra bold</option></select></label>
            {(activeLayer === "button" || activeLayer === "secondaryButton") && <>
              <label className="block text-xs text-neutral-400">Button background<input type="color" value={style.backgroundColor && style.backgroundColor !== "transparent" ? style.backgroundColor : "#111111"} onChange={(e) => patchStyle({ backgroundColor: e.target.value })} className="mt-1.5 h-10 w-full rounded-lg bg-neutral-950" /></label>
              <label className="block text-xs text-neutral-400">Button shape · {style.borderRadius ?? 999}px<input type="range" min="0" max="999" value={style.borderRadius ?? 999} onChange={(e) => patchStyle({ borderRadius: Number(e.target.value) })} className="mt-2 w-full accent-amber-400" /></label>
            </>}
          </div>}
          <p className="text-[10px] leading-relaxed text-neutral-600">Edits are a draft in this editor until you save. The public homepage is not changed until saving succeeds.</p>
        </aside>}
      </div>
    </section>
  );
  return editor;
}
