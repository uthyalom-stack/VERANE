"use client";

import { useMemo, useRef, useState } from "react";

const ELEMENTS = [
  { key: "subtitle", label: "Eyebrow / subtitle", sample: "UTHY LUXURY" },
  { key: "title", label: "Main heading", sample: "CLOTHED DIFFERENTLY." },
  { key: "description", label: "Description", sample: "Made with intention. Designed to stand apart." },
  { key: "button", label: "Main button", sample: "EXPLORE COLLECTION" },
  { key: "secondaryButton", label: "Second button", sample: "DISCOVER MORE" },
];

const DEFAULTS = {
  subtitle: { x: 8, y: 18, color: "#d0bd9d", fontSize: 12, align: "left" },
  title: { x: 8, y: 34, color: "#ffffff", fontSize: 34, align: "left" },
  description: { x: 8, y: 57, color: "#dedbd5", fontSize: 14, align: "left" },
  button: { x: 8, y: 78, color: "#111111", fontSize: 11, align: "left" },
  secondaryButton: { x: 42, y: 78, color: "#ffffff", fontSize: 11, align: "left" },
};

function safeElement(layout, key) {
  return { ...DEFAULTS[key], ...(layout?.[key] || {}) };
}

export default function HomepageVisualEditor({ sections, onChange }) {
  const [sectionKey, setSectionKey] = useState(sections[0]?.key || "");
  const [elementKey, setElementKey] = useState("title");
  const [device, setDevice] = useState("desktop");
  const dragRef = useRef(null);

  const section = sections.find((item) => item.key === sectionKey) || sections[0];
  const layout = section?.copyLayout || {};
  const selected = safeElement(layout, elementKey);
  const sectionElements = useMemo(() => ELEMENTS.filter((item) => {
    if (item.key === "subtitle") return Boolean(section?.subtitle);
    if (item.key === "title") return Boolean(section?.title);
    if (item.key === "description") return Boolean(section?.description);
    if (item.key === "button") return Boolean(section?.buttonText);
    if (item.key === "secondaryButton") return Boolean(section?.secondaryButtonText);
    return false;
  }), [section]);

  function updateElement(key, patch) {
    if (!section) return;
    const current = safeElement(section.copyLayout, key);
    const nextLayout = {
      ...(section.copyLayout || {}),
      [key]: { ...current, ...patch },
    };
    onChange(section.id || section.key, "copyLayout", nextLayout);
  }

  function setPositionFromPointer(event) {
    if (!dragRef.current || !section) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));
    updateElement(dragRef.current, { x: Math.round(x), y: Math.round(y) });
  }

  if (!section) return null;

  return (
    <section className="mb-8 overflow-hidden rounded-3xl border border-white/10 bg-[#111]">
      <div className="border-b border-white/10 p-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-amber-400">Visual homepage builder</p>
        <h2 className="mt-1 text-xl font-semibold">Select and arrange your text</h2>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-neutral-500">Choose a homepage section, select a text or button layer, then drag it directly on the preview. Adjust its position, colour and size below. This preview is drawn locally in the editor; it does not load the live storefront or make extra Worker requests.</p>
      </div>

      <div className="grid gap-5 p-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:p-5">
        <aside className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-semibold text-neutral-300">Homepage section</label>
            <select value={section.key} onChange={(event) => setSectionKey(event.target.value)} className="w-full rounded-xl border border-white/10 bg-black px-3 py-3 text-sm text-white">
              {sections.map((item) => <option key={item.key} value={item.key}>{item.title || item.key}</option>)}
            </select>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-neutral-300">Layers</p>
            <div className="space-y-1">
              {sectionElements.map((item) => (
                <button key={item.key} type="button" onClick={() => setElementKey(item.key)} className={`w-full rounded-xl border px-3 py-3 text-left text-xs transition ${elementKey === item.key ? "border-amber-400/60 bg-amber-400/10 text-amber-200" : "border-white/10 bg-black/40 text-neutral-400 hover:text-white"}`}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 rounded-xl border border-white/10 bg-black p-1">
            <button type="button" onClick={() => setDevice("desktop")} className={`flex-1 rounded-lg px-3 py-2 text-xs ${device === "desktop" ? "bg-white text-black" : "text-neutral-400"}`}>Desktop</button>
            <button type="button" onClick={() => setDevice("mobile")} className={`flex-1 rounded-lg px-3 py-2 text-xs ${device === "mobile" ? "bg-white text-black" : "text-neutral-400"}`}>Mobile</button>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-neutral-500">Design preview · {device}</span>
            <span className="text-[10px] text-neutral-600">Drag the selected layer</span>
          </div>
          <div className={`relative mx-auto overflow-hidden rounded-2xl border border-white/15 bg-[#21180f] touch-none ${device === "mobile" ? "max-w-[360px]" : "w-full"}`} style={{ height: device === "mobile" ? 440 : 360, backgroundImage: section.image ? `linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.18)),url("${section.image}")` : "radial-gradient(ellipse at 78% 25%,rgba(174,130,72,.38),transparent 42%),linear-gradient(125deg,#302315,#100d09)", backgroundSize: "cover", backgroundPosition: "center" }} onPointerMove={(event) => { if (dragRef.current) setPositionFromPointer(event); }} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }}>
            {sectionElements.map((item) => {
              const pos = safeElement(layout, item.key);
              const text = item.key === "subtitle" ? section.subtitle : item.key === "title" ? section.title : item.key === "description" ? section.description : item.key === "button" ? section.buttonText : section.secondaryButtonText;
              const active = elementKey === item.key;
              return (
                <button key={item.key} type="button" onPointerDown={(event) => { event.preventDefault(); setElementKey(item.key); dragRef.current = item.key; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={() => { dragRef.current = null; }} className={`absolute max-w-[82%] cursor-move touch-none break-words text-left ${active ? "z-20 outline outline-1 outline-dashed outline-amber-300 outline-offset-4" : "z-10"} `} style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: "translate(-8%, -20%)", color: pos.color, fontSize: device === "mobile" ? `min(${Math.max(9, pos.fontSize * .78)}px, 7vw)` : `${pos.fontSize}px`, textAlign: pos.align, fontWeight: item.key === "title" ? 500 : 400, lineHeight: item.key === "title" ? 1.05 : 1.4, background: item.key === "button" ? "#d0bd9d" : item.key === "secondaryButton" ? "rgba(0,0,0,.35)" : "transparent", border: ["button", "secondaryButton"].includes(item.key) ? "1px solid rgba(255,255,255,.45)" : "none", borderRadius: ["button", "secondaryButton"].includes(item.key) ? 999 : 0, padding: ["button", "secondaryButton"].includes(item.key) ? "10px 15px" : 0 }}>
                  {text || item.sample}
                </button>
              );
            })}
            <div className="pointer-events-none absolute bottom-3 right-4 text-[8px] tracking-[.3em] text-white/50">VÉRANE / THE HOUSE</div>
          </div>

          <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-white">{ELEMENTS.find((item) => item.key === elementKey)?.label || "Selected layer"}</p>
              <span className="text-[10px] text-neutral-500">Position & style</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs text-neutral-400">Horizontal position · {selected.x}%
                <input type="range" min="0" max="100" value={selected.x} onChange={(event) => updateElement(elementKey, { x: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="text-xs text-neutral-400">Vertical position · {selected.y}%
                <input type="range" min="0" max="100" value={selected.y} onChange={(event) => updateElement(elementKey, { y: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="text-xs text-neutral-400">Text colour
                <input type="color" value={selected.color} onChange={(event) => updateElement(elementKey, { color: event.target.value })} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-neutral-950 p-1" />
              </label>
              <label className="text-xs text-neutral-400">Text size · {selected.fontSize}px
                <input type="range" min="8" max="96" value={selected.fontSize} onChange={(event) => updateElement(elementKey, { fontSize: Number(event.target.value) })} className="mt-2 w-full accent-amber-400" />
              </label>
              <label className="text-xs text-neutral-400 sm:col-span-2">Text alignment
                <select value={selected.align} onChange={(event) => updateElement(elementKey, { align: event.target.value })} className="mt-2 w-full rounded-xl border border-white/10 bg-neutral-950 px-3 py-2 text-sm text-white">
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select>
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
