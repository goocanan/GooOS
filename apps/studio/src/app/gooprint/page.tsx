"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GooNavbar } from "@/components/GooNavbar";
import {
  ArrowLeft,
  Plus,
  Search,
  Sparkles,
  Copy,
  Edit3,
  Trash2,
  X,
  Image as ImageIcon,
  Sliders,
} from "lucide-react";

interface GuideImage {
  url: string;
  caption?: string;
}

interface GuideSetting {
  label: string;
  value: string;
}

interface PrintGuide {
  id: string;
  title: string;
  category: string;
  summary: string | null;
  printer: string | null;
  nozzle: string | null;
  material: string | null;
  slicerSettings: GuideSetting[];
  content: string;
  images: GuideImage[];
  updatedAt: string;
}

const CATEGORIES = [
  "Settingan",
  "Bahan",
  "Maintenance",
  "Troubleshooting",
  "Tips & Trik",
];

export default function GooPrintPage() {
  const router = useRouter();
  const [guides, setGuides] = useState<PrintGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterPrinter, setFilterPrinter] = useState("");
  const [filterNozzle, setFilterNozzle] = useState("");
  const [filterMaterial, setFilterMaterial] = useState("");

  // Reader & Editor
  const [activeGuide, setActiveGuide] = useState<PrintGuide | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Settingan");
  const [summary, setSummary] = useState("");
  const [printer, setPrinter] = useState("");
  const [nozzle, setNozzle] = useState("");
  const [material, setMaterial] = useState("");
  const [slicerSettings, setSlicerSettings] = useState<GuideSetting[]>([]);
  const [content, setContent] = useState("");
  const [images, setImages] = useState<GuideImage[]>([]);

  // AI Template generator
  const [aiTopic, setAiTopic] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadGuides = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/gooprint");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setGuides(json.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGuides();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guides.filter((g) => {
      if (filterCat !== "all" && g.category !== filterCat) return false;
      if (filterPrinter.trim() && !(g.printer || "").toLowerCase().includes(filterPrinter.trim().toLowerCase())) return false;
      if (filterNozzle.trim() && !(g.nozzle || "").toLowerCase().includes(filterNozzle.trim().toLowerCase())) return false;
      if (filterMaterial.trim() && !(g.material || "").toLowerCase().includes(filterMaterial.trim().toLowerCase())) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.summary || "").toLowerCase().includes(q) ||
        (g.content || "").toLowerCase().includes(q)
      );
    });
  }, [guides, search, filterCat, filterPrinter, filterNozzle, filterMaterial]);

  const openNewEditor = () => {
    setEditingId(null);
    setTitle("");
    setCategory("Settingan");
    setSummary("");
    setPrinter("");
    setNozzle("");
    setMaterial("");
    setSlicerSettings([
      { label: "Nozzle Temp", value: "" },
      { label: "Bed Temp", value: "" },
      { label: "Layer Height", value: "" },
    ]);
    setContent("");
    setImages([]);
    setAiTopic("");
    setEditorOpen(true);
  };

  const openEditEditor = (g: PrintGuide) => {
    setEditingId(g.id);
    setTitle(g.title);
    setCategory(g.category || "Settingan");
    setSummary(g.summary || "");
    setPrinter(g.printer || "");
    setNozzle(g.nozzle || "");
    setMaterial(g.material || "");
    setSlicerSettings(Array.isArray(g.slicerSettings) ? g.slicerSettings : []);
    setContent(g.content || "");
    setImages(Array.isArray(g.images) ? g.images : []);
    setAiTopic("");
    setEditorOpen(true);
  };

  const duplicateGuide = (g: PrintGuide) => {
    setEditingId(null);
    setTitle(`${g.title} (Salinan)`);
    setCategory(g.category || "Settingan");
    setSummary(g.summary || "");
    setPrinter(g.printer || "");
    setNozzle(g.nozzle || "");
    setMaterial(g.material || "");
    setSlicerSettings(Array.isArray(g.slicerSettings) ? [...g.slicerSettings] : []);
    setContent(g.content || "");
    setImages(Array.isArray(g.images) ? [...g.images] : []);
    setActiveGuide(null);
    setEditorOpen(true);
  };

  const handleGenerateTemplate = async () => {
    if (!aiTopic.trim()) return;
    setAiBusy(true);
    try {
      const res = await fetch("/api/gooprint/generate-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          printer: printer.trim() || undefined,
          nozzle: nozzle.trim() || undefined,
          material: material.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        notify(json.error || "Gagal membuat template AI.");
        return;
      }
      const d = json.data;
      if (d.title) setTitle(d.title);
      if (d.category && CATEGORIES.includes(d.category)) setCategory(d.category);
      if (d.summary) setSummary(d.summary);
      if (d.printer) setPrinter(d.printer);
      if (d.nozzle) setNozzle(d.nozzle);
      if (d.material) setMaterial(d.material);
      if (Array.isArray(d.slicerSettings)) setSlicerSettings(d.slicerSettings);
      if (d.content) setContent(d.content);
      notify("Template AI berhasil diisi! Silakan edit sesuai kebutuhan sebelum simpan.");
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      category,
      summary: summary.trim() || null,
      printer: printer.trim() || null,
      nozzle: nozzle.trim() || null,
      material: material.trim() || null,
      slicerSettings: slicerSettings.filter((s) => s.label.trim()),
      content,
      images: images.filter((img) => img.url.trim()),
    };

    const res = await fetch(editingId ? `/api/gooprint/${editingId}` : "/api/gooprint", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!json.success) {
      notify(json.error || "Gagal menyimpan artikel.");
      return;
    }
    setEditorOpen(false);
    setActiveGuide(json.data);
    notify(editingId ? "Artikel diperbarui." : "Artikel disimpan.");
    await loadGuides();
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/gooprint/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (json.success) {
      setActiveGuide(null);
      notify("Artikel dihapus.");
      await loadGuides();
    }
  };

  const copySettings = (settings: GuideSetting[]) => {
    const text = settings.map((s) => `${s.label}: ${s.value}`).join("\n");
    navigator.clipboard?.writeText(text);
    notify("Settingan disalin ke clipboard.");
  };

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-950 text-slate-100">
      <GooNavbar />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 pb-12 pt-3 space-y-5">
        {/* Header */}
        <header className="rounded-2xl border border-slate-800 bg-slate-900/90 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-800 bg-slate-950 text-xs font-semibold text-slate-300 hover:text-white shrink-0 cursor-pointer"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-white break-words">
                GooPrint — Tips &amp; Trik 3D Printing
              </h1>
              <p className="text-[11px] text-slate-400 break-words">
                Settingan rekomendasi, panduan bahan, maintenance, dan troubleshooting — bisa diedit manual atau dibuatkan template awalnya oleh AI.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewEditor}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tulis Tips / Artikel</span>
          </button>
        </header>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, isi, atau tips..."
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
          >
            <option value="all">Semua Kategori</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="text"
            value={filterPrinter}
            onChange={(e) => setFilterPrinter(e.target.value)}
            placeholder="Filter Printer (mis. A1 Mini)"
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={filterNozzle}
              onChange={(e) => setFilterNozzle(e.target.value)}
              placeholder="Nozzle"
              className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs text-white min-w-0"
            />
            <input
              type="text"
              value={filterMaterial}
              onChange={(e) => setFilterMaterial(e.target.value)}
              placeholder="Bahan"
              className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-2 text-xs text-white min-w-0"
            />
          </div>
        </div>

        {/* Articles Grid */}
        {loading ? (
          <div className="text-center py-12 text-xs text-slate-500">Memuat artikel...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-300">Belum ada artikel GooPrint.</p>
            <p className="text-xs text-slate-500">
              Klik &ldquo;Tulis Tips / Artikel&rdquo; untuk membuat manual atau minta AI membuatkan template awal.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGuide(g)}
                className="text-left rounded-2xl border border-slate-800 bg-slate-900/70 hover:border-cyan-500/40 overflow-hidden transition cursor-pointer flex flex-col min-w-0"
              >
                {g.images?.[0]?.url && (
                  <img
                    src={g.images[0].url}
                    alt={g.images[0].caption || g.title}
                    className="w-full h-40 object-cover bg-slate-950"
                  />
                )}
                <div className="p-4 space-y-2 flex-1 flex flex-col">
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold">
                      {g.category}
                    </span>
                    {g.printer && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {g.printer}
                      </span>
                    )}
                    {g.nozzle && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {g.nozzle}
                      </span>
                    )}
                    {g.material && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {g.material}
                      </span>
                    )}
                  </div>
                  <h2 className="text-sm font-bold text-white break-words">{g.title}</h2>
                  {g.summary && (
                    <p className="text-xs text-slate-400 break-words flex-1">{g.summary}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Reader Modal */}
      {activeGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold">
                    {activeGuide.category}
                  </span>
                  {activeGuide.printer && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">{activeGuide.printer}</span>}
                  {activeGuide.nozzle && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">{activeGuide.nozzle}</span>}
                  {activeGuide.material && <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">{activeGuide.material}</span>}
                </div>
                <h2 className="text-lg font-bold text-white break-words">{activeGuide.title}</h2>
                {activeGuide.summary && <p className="text-xs text-slate-400 break-words">{activeGuide.summary}</p>}
              </div>
              <button type="button" onClick={() => setActiveGuide(null)} className="text-slate-400 hover:text-white shrink-0 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeGuide.slicerSettings?.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-300 inline-flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" /> Parameter Slicer
                  </span>
                  <button
                    type="button"
                    onClick={() => copySettings(activeGuide.slicerSettings)}
                    className="text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> Salin
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {activeGuide.slicerSettings.map((s, idx) => (
                    <div key={idx} className="flex justify-between gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5">
                      <span className="text-slate-400">{s.label}</span>
                      <span className="font-mono font-semibold text-white">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeGuide.images?.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeGuide.images.map((img, idx) => (
                  <figure key={idx} className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
                    <img src={img.url} alt={img.caption || activeGuide.title} className="w-full h-48 object-cover" />
                    {img.caption && <figcaption className="px-3 py-1.5 text-[11px] text-slate-400">{img.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            )}

            <div className="whitespace-pre-wrap break-words text-sm text-slate-200 leading-relaxed">
              {activeGuide.content}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => duplicateGuide(activeGuide)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Duplikat sebagai Template
              </button>
              <button
                type="button"
                onClick={() => {
                  const g = activeGuide;
                  setActiveGuide(null);
                  openEditEditor(g);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                onClick={() => handleDelete(activeGuide.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editor Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                {editingId ? "Edit Artikel GooPrint" : "Tulis Tips / Artikel Baru"}
              </h2>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* AI Template Generator */}
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 space-y-2">
              <div className="text-xs font-bold text-indigo-300 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Buat Template Awal dengan Gemini AI
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Contoh: Settingan Printer BambuLab A1 Mini Dengan 0.2mm Nozzle"
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={aiBusy || !aiTopic.trim()}
                  onClick={handleGenerateTemplate}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  {aiBusy ? "Membuat..." : "Buat Template"}
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul artikel"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={printer}
                  onChange={(e) => setPrinter(e.target.value)}
                  placeholder="Printer (mis. BambuLab A1 Mini)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={nozzle}
                  onChange={(e) => setNozzle(e.target.value)}
                  placeholder="Nozzle (mis. 0.2mm)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Bahan (mis. PLA / PETG)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ringkasan singkat (opsional)"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />

              {/* Slicer Settings */}
              <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">Parameter Slicer</span>
                  <button
                    type="button"
                    onClick={() => setSlicerSettings([...slicerSettings, { label: "", value: "" }])}
                    className="text-cyan-400 hover:underline cursor-pointer"
                  >
                    + Tambah Baris
                  </button>
                </div>
                {slicerSettings.map((s, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      value={s.label}
                      onChange={(e) => {
                        const next = [...slicerSettings];
                        next[idx] = { ...s, label: e.target.value };
                        setSlicerSettings(next);
                      }}
                      placeholder="Parameter (mis. Layer Height)"
                      className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={s.value}
                      onChange={(e) => {
                        const next = [...slicerSettings];
                        next[idx] = { ...s, value: e.target.value };
                        setSlicerSettings(next);
                      }}
                      placeholder="Nilai (mis. 0.08mm)"
                      className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setSlicerSettings(slicerSettings.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Images */}
              <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200 inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" /> Gambar
                  </span>
                  <button
                    type="button"
                    onClick={() => setImages([...images, { url: "", caption: "" }])}
                    className="text-cyan-400 hover:underline cursor-pointer"
                  >
                    + Tambah Gambar
                  </button>
                </div>
                {images.map((img, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={img.url}
                      onChange={(e) => {
                        const next = [...images];
                        next[idx] = { ...img, url: e.target.value };
                        setImages(next);
                      }}
                      placeholder="URL Gambar (https://...)"
                      className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={img.caption || ""}
                      onChange={(e) => {
                        const next = [...images];
                        next[idx] = { ...img, caption: e.target.value };
                        setImages(next);
                      }}
                      placeholder="Caption (opsional)"
                      className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setImages(images.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <textarea
                rows={8}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Isi artikel, langkah-langkah, catatan, atau tips..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-white leading-relaxed"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
                >
                  Simpan Artikel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-[60] rounded-xl border border-cyan-500/40 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
