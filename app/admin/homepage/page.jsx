"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import BrandSectionsContent from "@/app/admin/brand-sections/page";
import HomepageVisualEditor from "@/components/admin/HomepageVisualEditor";

/**
 * Manage homepage sections for authenticated administrators.
 */
export default function HomepageSettings() {
  const router = useRouter();

  const [sessionAdmin, setSessionAdmin] = useState(null);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [draggedSectionId, setDraggedSectionId] = useState(null);
  const [showAllLayoutSections, setShowAllLayoutSections] = useState(false);

  const [newSection, setNewSection] = useState({
    key: "",
    title: "",
    type: "text",
  });

  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch("/api/admin/session", { cache: "no-store" });
        const data = await res.json().catch(() => null);

        if (!res.ok || !data?.admin) {
          router.replace("/admin/login");
          return;
        }

        setSessionAdmin(data.admin);

        if (data.admin.role === "SUPERADMIN") {
          loadSections();
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error("Session load error:", err);
        router.replace("/admin/login");
      }
    }

    checkSession();
  }, [router]);

  async function loadSections() {
    try {
      setLoading(true);
      setMessage("");

      const response = await fetch(
        "/api/admin/homepage",
        {
          cache: "no-store",
        }
      );

      if (!response.ok) {
        throw new Error(
          "Failed to load homepage settings"
        );
      }

      const data = await response.json();

      setSections(
        Array.isArray(data?.sections)
          ? data.sections
          : []
      );
    } catch (error) {
      console.error(
        "Failed to load homepage settings:",
        error
      );

      setMessage(
        "Could not load homepage settings."
      );
    } finally {
      setLoading(false);
    }
  }

  function updateSection(id, field, value) {
    setSections((current) =>
      current.map((section) =>
        (section.id || section.key) === id
          ? {
              ...section,
              [field]: value,
            }
          : section
      )
    );
  }

  async function uploadSectionImage(
    sectionId,
    field,
    file
  ) {
    if (!file) return;

    try {
      setMessage("Uploading image...");

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        "/api/admin/upload",
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok || !data?.success || !data?.url) {
        throw new Error(
          data?.error || "Image upload failed."
        );
      }

      updateSection(
        sectionId,
        field,
        data.url
      );

      setMessage(
        "Image uploaded successfully."
      );

      setTimeout(() => {
        setMessage("");
      }, 3000);
    } catch (error) {
      console.error(
        "Image upload failed:",
        error
      );

      setMessage(
        error?.message ||
          "Could not upload image."
      );
    }
  }

  function reorderSections(nextSections) {
    setSections(nextSections.map((section, sortOrder) => ({ ...section, sortOrder })));
  }

  function moveSection(index, direction) {
    const newIndex = index + direction;

    if (
      newIndex < 0 ||
      newIndex >= sections.length
    ) {
      return;
    }

    const newSections = [...sections];

    [
      newSections[index],
      newSections[newIndex],
    ] = [
      newSections[newIndex],
      newSections[index],
    ];

    setSections(
      newSections.map((section, position) => ({
        ...section,
        sortOrder: position,
      }))
    );
  }

  function moveSectionToIndex(fromId, toIndex) {
    const fromIndex = sections.findIndex((item) => (item.id || item.key) === fromId);
    if (fromIndex < 0 || toIndex < 0 || toIndex >= sections.length || fromIndex === toIndex) return;
    const reordered = [...sections];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    setSections(reordered.map((section, sortOrder) => ({ ...section, sortOrder })));
  }

  function addSection() {
    const rawKey = newSection.key.trim();

    if (!rawKey) {
      window.alert("Section key required.");
      return;
    }

    const key = rawKey
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-_]/g, "");

    if (!key) {
      window.alert(
        "Please enter a valid section key."
      );
      return;
    }

    const existingSection = sections.some(
      (section) => section.key === key
    );

    if (existingSection) {
      window.alert(
        "A section with this key already exists."
      );
      return;
    }

    const section = {
      key,
      title:
        newSection.title.trim() || rawKey,
      type: newSection.type || "text",
      enabled: true,
      sortOrder: sections.length,
      subtitle: "",
      description: "",
      image: "",
      mobileImage: "",
      contentPosition: "left",
      lightTextColor: "#ffffff",
      darkTextColor: "#ffffff",
      buttonText: "",
      buttonLink: "",
      secondaryButtonText: "",
      secondaryButtonLink: "",
    };

    setSections((current) => [
      ...current,
      section,
    ]);

    setNewSection({
      key: "",
      title: "",
      type: "text",
    });

    setShowAddForm(false);
  }

  async function saveSections() {
    if (saving) return;

    try {
      setSaving(true);
      setMessage("");

      const response = await fetch(
        "/api/admin/homepage",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sections,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Could not save."
        );
      }

      setSections(
        Array.isArray(data?.sections)
          ? data.sections
          : sections
      );

      setMessage("Saved successfully.");
    } catch (error) {
      console.error(
        "Failed to save homepage settings:",
        error
      );

      setMessage(
        error?.message || "Could not save."
      );
    } finally {
      setSaving(false);

      setTimeout(() => {
        setMessage("");
      }, 3000);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-neutral-500">
          Loading homepage settings...
        </p>
      </main>
    );
  }

  if (sessionAdmin && sessionAdmin.role !== "SUPERADMIN") {
    return <BrandSectionsContent />;
  }

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">

        {/* HEADER */}
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">

          <div>
            <button
              type="button"
              onClick={() =>
                router.push("/admin")
              }
              className="text-sm text-neutral-500 transition hover:text-white"
            >
              ← Back
            </button>

            <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.4em] text-amber-400">
              Site Management
            </p>

            <h1 className="mt-2 text-4xl font-black tracking-[-0.04em]">
              Homepage
            </h1>

            <p className="mt-2 text-sm text-neutral-500">
              Control the content and order of your
              homepage sections.
            </p>
          </div>

          <div className="flex gap-3">

            <button
              type="button"
              onClick={() =>
                setShowAddForm(
                  (current) => !current
                )
              }
              className="rounded-full border border-white/10 px-5 py-3 text-sm font-bold transition hover:border-white/20 hover:bg-white/[0.04]"
            >
              {showAddForm
                ? "Cancel"
                : "+ Add Section"}
            </button>

            <button
              type="button"
              onClick={saveSections}
              disabled={saving}
              className="rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : "Save Changes"}
            </button>

          </div>
        </div>

        {/* STATUS MESSAGE */}
        {message && (
          <div
            className={`mb-6 rounded-2xl border px-5 py-4 text-sm ${
              message.toLowerCase().includes("could not") ||
              message.toLowerCase().includes("failed") ||
              message.toLowerCase().includes("unauthorized")
                ? "border-red-500/20 bg-red-500/5 text-red-400"
                : "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
            }`}
          >
            {message}
          </div>
        )}

        {/* ADD SECTION */}
        {showAddForm && (
          <div className="mb-8 rounded-3xl border border-white/10 bg-neutral-950 p-6">

            <div className="mb-5">
              <h2 className="font-bold">
                Add Homepage Section
              </h2>

              <p className="mt-1 text-xs text-neutral-600">
                Create a new editable section for
                the homepage.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-3">

              <input
                value={newSection.key}
                onChange={(event) =>
                  setNewSection((current) => ({
                    ...current,
                    key: event.target.value,
                  }))
                }
                className="rounded-xl border border-white/10 bg-black px-4 py-3 text-sm outline-none transition focus:border-amber-400/40"
                placeholder="Section key"
              />

              <input
                value={newSection.title}
                onChange={(event) =>
                  setNewSection((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
                className="rounded-xl border border-white/10 bg-black px-4 py-3 text-sm outline-none transition focus:border-amber-400/40"
                placeholder="Section title"
              />

              <button
                type="button"
                onClick={addSection}
                className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-black transition hover:bg-neutral-200"
              >
                Add Section
              </button>

            </div>
          </div>
        )}

        <HomepageVisualEditor sections={sections} onChange={updateSection} onReorder={reorderSections} onUploadImage={uploadSectionImage} onSave={saveSections} saving={saving} />

        <p className="mt-5 text-center text-xs text-neutral-600">Select an element in the live homepage to edit it. Use the section controls in the editor to reorder or hide sections.</p>
      </div>
    </main>
  );
}