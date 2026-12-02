"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SEASONAL_THEME_PRESETS, SEASONAL_THEME_CATEGORIES } from "@/lib/seasonal-themes";

const emptyTheme = (preset) => ({
  id: `theme-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name: preset.name,
  presetId: preset.id,
  status: "draft",
  startAt: "",
  endAt: "",
  timezone: "Africa/Lagos",
  headline: preset.headline,
  subheadline: preset.subheadline,
  customColors: {},
  sections: preset.sections.map((id) => ({ id, enabled: true })),
});

function localDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

export default function SeasonalThemesPage() {
  const [themes, setThemes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/admin/seasonal-themes", { cache: "no-store", credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load themes.");
      setThemes(data.themes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectedPreset = useMemo(
    () => SEASONAL_THEME_PRESETS.find((preset) => preset.id === selected?.presetId) || null,
    [selected]
  );

  useEffect(() => {
    if (!selected || !selectedPreset) return undefined;
    const frame = requestAnimationFrame(() => {
      document.getElementById("theme-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selected?.id, selectedPreset?.id]);
  const filteredPresets = useMemo(
    () => category === "All" ? SEASONAL_THEME_PRESETS : SEASONAL_THEME_PRESETS.filter((preset) => preset.category === category),
    [category]
  );

  function startNew(preset) {
    setSelected(emptyTheme(preset));
    setNotice("");
    setError("");
  }

  function update(field, value) {
    setSelected((current) => current ? { ...current, [field]: value } : current);
    setNotice("");
  }

  function updateColor(key, value) {
    setSelected((current) => current ? { ...current, customColors: { ...current.customColors, [key]: value } } : current);
  }

  function toggleSection(id) {
    setSelected((current) => current ? {
      ...current,
      sections: current.sections.map((section) => section.id === id ? { ...section, enabled: !section.enabled } : section),
    } : current);
  }

  async function persist(nextThemes, successMessage) {
    try {
      setSaving(true);
      setError("");
      setNotice("");
      const response = await fetch("/api/admin/seasonal-themes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ themes: nextThemes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save themes.");
      setThemes(data.themes || []);
      setNotice(successMessage);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveDraft() {
    if (!selected) return;
    const next = [...themes.filter((theme) => theme.id !== selected.id), { ...selected, status: "draft" }];
    if (await persist(next, "Draft saved. It is not visible to customers.")) {
      setSelected({ ...selected, status: "draft" });
    }
  }

  async function scheduleTheme() {
    if (!selected) return;
    if (!selected.startAt || !selected.endAt) {
      setError("Choose both a start and end date before scheduling.");
      return;
    }
    const scheduled = { ...selected, status: "scheduled", startAt: new Date(selected.startAt).toISOString(), endAt: new Date(selected.endAt).toISOString(), timezone: "Africa/Lagos" };
    const next = [...themes.filter((theme) => theme.id !== selected.id), scheduled];
    if (await persist(next, "Theme scheduled. It will activate and expire automatically.")) {
      setSelected(scheduled);
    }
  }

  async function disableTheme(theme) {
    const next = themes.map((item) => item.id === theme.id ? { ...item, status: "disabled" } : item);
    await persist(next, "Theme disabled. The original storefront appearance is restored.");
  }

  async function deleteTheme(theme) {
    if (!window.confirm(`Delete "${theme.name}" from your theme library?`)) return;
    const next = themes.filter((item) => item.id !== theme.id);
    if (await persist(next, "Theme deleted.")) {
      if (selected?.id === theme.id) setSelected(null);
    }
  }

  const statusLabel = (theme) => {
    if (theme.status === "disabled") return "Disabled";
    if (theme.status === "draft") return "Draft";
    const now = Date.now();
    if (Date.parse(theme.startAt) > now) return "Scheduled";
    if (Date.parse(theme.endAt) <= now) return "Expired";
    return "Active";
  };

  if (loading) return <main className="min-h-screen bg-[#080808] text-white grid place-items-center"><p className="text-sm text-white/50">Loading seasonal studio…</p></main>;

  return (
    <main className="min-h-screen bg-[#080808] text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-7 lg:px-10">
        <header className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-[.32em] text-amber-400">Storefront appearance / Seasonal studio</p>
          <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Seasonal themes</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-white/45">Give your storefront a fresh look for every moment that matters. Choose a designed preset, customise it and schedule it.</p></div>
            <div className="rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 text-xs text-white/60">Store timezone <strong className="ml-2 text-white">Africa/Lagos</strong></div>
          </div>
        </header>

        {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
        {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <section className="mb-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4"><p className="text-xs text-white/45">Saved themes</p><p className="mt-2 text-3xl font-semibold">{themes.length}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4"><p className="text-xs text-white/45">Currently active</p><p className="mt-2 text-3xl font-semibold">{themes.filter((theme) => statusLabel(theme) === "Active").length}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[.03] p-4"><p className="text-xs text-white/45">Upcoming</p><p className="mt-2 text-3xl font-semibold">{themes.filter((theme) => statusLabel(theme) === "Scheduled").length}</p></div>
        </section>

        <section className="mb-10">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h2 className="text-xl font-semibold">Designed for every season</h2><p className="mt-1 text-sm text-white/40">Select a preset to open it in the editor. Your edits are saved as your own store copy.</p></div><select value={category} onChange={(event) => setCategory(event.target.value)} className="rounded-xl border border-white/10 bg-[#171717] px-3 py-2.5 text-sm text-white"><option>All</option>{SEASONAL_THEME_CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPresets.map((preset) => (
              <article key={preset.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#121212]">
                <div className="relative h-32 overflow-hidden p-4" style={{ background: `linear-gradient(120deg, ${preset.colors.background}, ${preset.colors.secondary})` }}>
                  <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full opacity-20 blur-2xl" style={{ background: preset.colors.primary }} />
                  <p className="relative text-[9px] font-bold uppercase tracking-[.25em]" style={{ color: preset.colors.primary }}>{preset.occasion}</p>
                  <h3 className="relative mt-4 max-w-[85%] text-xl font-semibold leading-tight" style={{ color: preset.colors.text }}>{preset.headline}</h3>
                  <div className="absolute bottom-3 right-4 flex gap-1.5">{Object.values(preset.colors).slice(0, 5).map((color, index) => <span key={index} className="h-3 w-3 rounded-full border border-black/10" style={{ background: color }} />)}</div>
                </div>
                <div className="p-4"><div className="flex items-center justify-between gap-2"><p className="font-medium">{preset.name}</p><span className="text-[10px] text-white/35">{preset.category}</span></div><p className="mt-2 min-h-10 text-xs leading-5 text-white/45">{preset.description}</p><button onClick={() => startNew(preset)} className="mt-4 w-full rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold transition hover:border-amber-300/60 hover:bg-amber-300/10">Customise this theme</button></div>
              </article>
            ))}
          </div>
        </section>

        {selected && selectedPreset && (
          <section id="theme-editor" className="scroll-mt-24 rounded-3xl border border-amber-300/20 bg-[#11110F] p-4 sm:p-6">
            <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-[10px] uppercase tracking-[.3em] text-amber-300">Theme editor</p><h2 className="mt-2 text-2xl font-semibold">{selected.name}</h2><p className="mt-1 text-sm text-white/40">Customise the content and palette. Core shopping and checkout components remain protected.</p></div><button onClick={() => setSelected(null)} className="self-start rounded-lg border border-white/10 px-3 py-2 text-xs text-white/60">Close editor</button></div>
            <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
              <div className="space-y-5">
                <label className="block text-xs text-white/55">Theme name<input value={selected.name} onChange={(event) => update("name", event.target.value)} maxLength={100} className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white"/></label>
                <label className="block text-xs text-white/55">Campaign headline<input value={selected.headline} onChange={(event) => update("headline", event.target.value)} maxLength={160} className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white"/></label>
                <label className="block text-xs text-white/55">Supporting message<textarea value={selected.subheadline} onChange={(event) => update("subheadline", event.target.value)} maxLength={240} rows={2} className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white"/></label>
                <div><p className="mb-3 text-xs font-semibold text-white/65">Colour palette</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{["primary","secondary","background","surface","text","accent"].map((key) => <label key={key} className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5 text-xs capitalize text-white/60"><input type="color" value={selected.customColors?.[key] || selectedPreset.colors[key]} onChange={(event) => updateColor(key, event.target.value)} className="h-8 w-9 cursor-pointer rounded border-0 bg-transparent"/>{key}</label>)}</div></div>
                <div><p className="mb-3 text-xs font-semibold text-white/65">Approved storefront sections</p><div className="grid gap-2 sm:grid-cols-2">{selected.sections.map((section) => <label key={section.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/65"><input type="checkbox" checked={section.enabled} onChange={() => toggleSection(section.id)} className="accent-amber-400"/><span>{section.id.replaceAll("-", " ")}</span></label>)}</div><p className="mt-2 text-[11px] text-white/35">These settings define the seasonal content slots. Existing essential storefront sections remain intact.</p></div>
                <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs text-white/55">Start date and time<input type="datetime-local" value={localDateTime(selected.startAt)} onChange={(event) => update("startAt", event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white"/></label><label className="block text-xs text-white/55">End date and time<input type="datetime-local" value={localDateTime(selected.endAt)} onChange={(event) => update("endAt", event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white"/></label></div>
                <p className="text-[11px] text-white/35">Times use Africa/Lagos. Scheduled themes cannot overlap. The original storefront appearance returns automatically at the end time.</p>
                <div className="flex flex-wrap gap-2"><button disabled={saving} onClick={saveDraft} className="rounded-xl border border-white/15 px-4 py-3 text-xs font-semibold disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button><button disabled={saving} onClick={scheduleTheme} className="rounded-xl bg-amber-300 px-5 py-3 text-xs font-bold text-black disabled:opacity-50">{saving ? "Saving…" : "Schedule theme"}</button></div>
              </div>
              <div className="lg:sticky lg:top-24 lg:self-start"><p className="mb-3 text-xs font-semibold text-white/55">Theme preview</p><div className="overflow-hidden rounded-2xl border border-white/10 shadow-2xl" style={{ background: selected.customColors?.background || selectedPreset.colors.background, color: selected.customColors?.text || selectedPreset.colors.text }}><div className="px-4 py-3 text-center text-[9px] font-bold uppercase tracking-[.2em]" style={{ background: selected.customColors?.secondary || selectedPreset.colors.secondary, color: selected.customColors?.primary || selectedPreset.colors.primary }}>A seasonal moment from your store</div><div className="p-6 sm:p-8"><p className="text-[9px] font-bold uppercase tracking-[.25em]" style={{ color: selected.customColors?.primary || selectedPreset.colors.primary }}>{selectedPreset.occasion}</p><h3 className="mt-4 text-3xl font-semibold leading-tight">{selected.headline}</h3><p className="mt-3 max-w-sm text-xs leading-6 opacity-70">{selected.subheadline}</p><div className="mt-6 inline-flex rounded-full px-5 py-3 text-[10px] font-bold uppercase tracking-wider" style={{ background: selected.customColors?.primary || selectedPreset.colors.primary, color: selected.customColors?.secondary || selectedPreset.colors.secondary }}>Explore the edit</div><div className="mt-8 grid grid-cols-3 gap-2">{[1,2,3].map((item) => <div key={item} className="aspect-[3/4] rounded-lg opacity-80" style={{ background: selected.customColors?.surface || selectedPreset.colors.surface, border: "1px solid currentColor", opacity:.16 }}/>)}</div></div></div><p className="mt-3 text-[11px] text-white/35">Preview illustration. Check the live storefront on desktop and mobile after scheduling.</p></div>
            </div>
          </section>
        )}

        <section className="mb-10">
          <div className="mb-4 flex items-end justify-between"><div><h2 className="text-xl font-semibold">My themes</h2><p className="mt-1 text-sm text-white/40">Drafts, scheduled themes and past campaigns.</p></div><button onClick={load} className="text-xs text-amber-300 hover:text-amber-200">Refresh</button></div>
          {themes.length === 0 ? <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/40">You have not saved a theme yet. Choose a preset above to get started.</div> : <div className="space-y-2">{themes.map((theme) => <div key={theme.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[.025] p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{theme.name}</p><span className={`rounded-full px-2.5 py-1 text-[10px] ${statusLabel(theme) === "Active" ? "bg-emerald-400/10 text-emerald-300" : statusLabel(theme) === "Scheduled" ? "bg-sky-400/10 text-sky-300" : "bg-white/10 text-white/50"}`}>{statusLabel(theme)}</span></div><p className="mt-1 text-xs text-white/40">{theme.startAt ? new Date(theme.startAt).toLocaleString("en-NG") : "No schedule"}{theme.endAt ? ` — ${new Date(theme.endAt).toLocaleString("en-NG")}` : ""}</p></div><div className="flex flex-wrap gap-2"><button onClick={() => setSelected(theme)} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Edit</button>{theme.status !== "disabled" && <button onClick={() => disableTheme(theme)} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Disable</button>}<button onClick={() => deleteTheme(theme)} className="rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-300">Delete</button></div></div>)}</div>}
        </section>


      </div>
    </main>
  );
}
