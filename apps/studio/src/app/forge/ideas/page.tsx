"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import {
  ForgeIdeaRelationType,
  ForgeIdeaStatus,
  ForgePriority,
  ForgeProjectTemplate,
  IDEA_STATUS_META,
  PRIORITY_META,
  PROJECT_TEMPLATE_META,
} from "@/lib/forge/types";
import {
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  ArrowRightLeft,
  Link2,
  Trash2,
  ExternalLink,
  Zap,
  X,
} from "lucide-react";

const LIFECYCLE_COLUMNS: ForgeIdeaStatus[] = [
  "inbox",
  "reviewing",
  "developing",
  "ready",
  "converted",
];

export default function ForgeIdeasPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [viewMode, setViewMode] = useState<"list" | "kanban" | "mindmap">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Inline Quick Capture
  const [quickInput, setQuickInput] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);

  // Create New Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newPriority, setNewPriority] = useState<ForgePriority>("medium");

  // Edit / Develop Idea form
  const [editForm, setEditForm] = useState<any>(null);
  const [newFeature, setNewFeature] = useState("");
  const [newRisk, setNewRisk] = useState("");
  const [newRefTitle, setNewRefTitle] = useState("");
  const [newRefUrl, setNewRefUrl] = useState("");
  const [relTargetId, setRelTargetId] = useState("");
  const [relType, setRelType] = useState<ForgeIdeaRelationType>("related_to");

  // Convert to Project Modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertName, setConvertName] = useState("");
  const [convertTemplate, setConvertTemplate] = useState<ForgeProjectTemplate>("electronics");
  const [convertNextAction, setConvertNextAction] = useState("");
  const [includeDescription, setIncludeDescription] = useState(true);
  const [includeSolution, setIncludeSolution] = useState(true);
  const [includeRisks, setIncludeRisks] = useState(true);
  const [includeReferences, setIncludeReferences] = useState(true);
  const [converting, setConverting] = useState(false);

  useEffect(() => {
    const paramId = searchParams.get("id");
    const wantNew = searchParams.get("new") === "1";
    if (wantNew) setCreateOpen(true);
    if (paramId) setSelectedId(paramId);
    else if (!selectedId && data.ideas.length > 0) setSelectedId(data.ideas[0].id);
  }, [searchParams, data.ideas, selectedId]);

  const selectedIdea = useMemo(
    () => data.ideas.find((i) => i.id === selectedId) || null,
    [data.ideas, selectedId]
  );

  useEffect(() => {
    if (selectedIdea) {
      setEditForm({
        ...selectedIdea,
        features: Array.isArray(selectedIdea.features) ? selectedIdea.features : [],
        risks: Array.isArray(selectedIdea.risks) ? selectedIdea.risks : [],
        referencesList: Array.isArray(selectedIdea.referencesList)
          ? selectedIdea.referencesList
          : [],
        tagsText: Array.isArray(selectedIdea.tags) ? selectedIdea.tags.join(", ") : "",
      });
      setActiveContext({
        contextType: "idea",
        contextId: selectedIdea.id,
        label: `Idea: ${selectedIdea.title}`,
      });
    } else {
      setEditForm(null);
    }
  }, [selectedIdea, setActiveContext]);

  const filteredIdeas = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.ideas.filter((idea) => {
      if (statusFilter !== "all" && idea.status !== statusFilter) return false;
      if (statusFilter === "all" && idea.isArchived) return false;
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        (idea.rawInput || "").toLowerCase().includes(q) ||
        (idea.description || "").toLowerCase().includes(q) ||
        (idea.category || "").toLowerCase().includes(q)
      );
    });
  }, [data.ideas, search, statusFilter]);

  const ideaRelations = useMemo(() => {
    if (!selectedIdea) return [];
    return data.ideaRelationships.filter(
      (r) => r.sourceIdeaId === selectedIdea.id || r.targetId === selectedIdea.id
    );
  }, [data.ideaRelationships, selectedIdea]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    setQuickBusy(true);
    try {
      const res = await fetch("/api/forge/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawInput: quickInput.trim(), isQuickCapture: true }),
      });
      const json = await res.json();
      if (json.success) {
        setQuickInput("");
        setSelectedId(json.data.id);
        showToast("Ide masuk Inbox!");
        await refresh();
      } else {
        showToast(json.error || "Gagal menambah ide.");
      }
    } finally {
      setQuickBusy(false);
    }
  };

  const handleCreateDetailed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch("/api/forge/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDescription.trim(),
        category: newCategory.trim() || null,
        priority: newPriority,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewTitle("");
      setNewDescription("");
      setNewCategory("");
      setCreateOpen(false);
      setSelectedId(json.data.id);
      showToast("Ide baru dibuat.");
      await refresh();
    } else {
      showToast(json.error || "Gagal membuat ide.");
    }
  };

  const handleSaveIdea = async () => {
    if (!editForm) return;
    const tags = String(editForm.tagsText || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch(`/api/forge/ideas/${editForm.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editForm.title,
        description: editForm.description,
        problemStatement: editForm.problemStatement,
        proposedSolution: editForm.proposedSolution,
        category: editForm.category,
        tags,
        status: editForm.status,
        priority: editForm.priority,
        potential: Number(editForm.potential),
        feasibility: Number(editForm.feasibility),
        estimatedEffort: editForm.estimatedEffort,
        features: editForm.features,
        risks: editForm.risks,
        referencesList: editForm.referencesList,
      }),
    });
    const json = await res.json();
    if (json.success) {
      showToast("Pengembangan ide disimpan.");
      await refresh();
    } else {
      showToast(json.error || "Gagal memperbarui ide.");
    }
  };

  const handleQuickStatus = async (ideaId: string, nextStatus: ForgeIdeaStatus) => {
    const res = await fetch(`/api/forge/ideas/${ideaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (json.success) {
      showToast(`Status ide diubah ke ${IDEA_STATUS_META[nextStatus].label}`);
      await refresh();
    }
  };

  const handleAddRelationship = async () => {
    if (!selectedIdea || !relTargetId) return;
    const res = await fetch(`/api/forge/ideas/${selectedIdea.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_relationship",
        targetId: relTargetId,
        targetType: "idea",
        relationType: relType,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setRelTargetId("");
      showToast("Relasi ide ditambahkan.");
      await refresh();
    }
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIdea) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/forge/ideas/${selectedIdea.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: convertName.trim() || selectedIdea.title,
          template: convertTemplate,
          initialNextAction:
            convertNextAction.trim() || "Susun arsitektur awal & kebutuhan komponen BOM",
          includeDescription,
          includeSolution,
          includeRisks,
          includeReferences,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setConvertOpen(false);
        showToast(json.notice || "Ide berhasil dikonversi menjadi Proyek!");
        await refresh();
        router.push(`/forge/projects?id=${json.data.project.id}`);
      } else {
        showToast(json.error || "Gagal mengonversi ide.");
      }
    } finally {
      setConverting(false);
    }
  };

  const handleDeleteIdea = async (ideaId: string) => {
    const res = await fetch(`/api/forge/ideas/${ideaId}`, { method: "DELETE" });
    const json = await res.json();
    if (json.success) {
      showToast(json.archived ? "Ide diarsipkan (terhubung proyek)." : "Ide dihapus.");
      setSelectedId(null);
      await refresh();
    }
  };

  return (
    <ForgeShell
      title="Idea Management"
      subtitle="Capture First, Organize Later — Tangkap ide cepat, kembangkan solusi, hubungkan ide, lalu konversi menjadi Proyek."
    >
      <div className="space-y-4">
        {/* Inline Ultra-Fast Quick Capture (<30s) */}
        <form
          onSubmit={handleQuickAdd}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="flex items-center gap-2 flex-1">
            <Zap className="w-4 h-4 text-orange-400 shrink-0" />
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Tangkap ide cepat dalam <30 detik (contoh: Casing portable CNC dari profil 2020)..."
              className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={quickBusy || !quickInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {quickBusy ? "Menyimpan..." : "Simpan ke Inbox"}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Detailed</span>
            </button>
          </div>
        </form>

        {/* Toolbar: Views + Search + Status Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            {(["list", "kanban", "mindmap"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  viewMode === m
                    ? "bg-orange-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {m === "list" ? "List & Detail" : m === "kanban" ? "Kanban Lifecycle" : "Mind Map View"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari ide..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Status Aktif</option>
              {(Object.keys(IDEA_STATUS_META) as ForgeIdeaStatus[]).map((st) => (
                <option key={st} value={st}>
                  {IDEA_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* KANBAN VIEW */}
        {viewMode === "kanban" && (
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {LIFECYCLE_COLUMNS.map((col) => {
              const items = filteredIdeas.filter((i) => i.status === col);
              return (
                <div
                  key={col}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3 space-y-2.5 min-h-[280px]"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <span className="text-xs font-bold text-white">
                      {IDEA_STATUS_META[col].label}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setSelectedId(item.id);
                          setViewMode("list");
                        }}
                        className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-orange-500/40 p-2.5 space-y-1.5 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">{item.title}</div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>{item.category || "Uncategorized"}</span>
                          <span>P:{item.potential}/5 F:{item.feasibility}/5</span>
                        </div>
                        {col !== "converted" && (
                          <div className="flex gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                            {col === "inbox" && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(item.id, "reviewing")}
                                className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px]"
                              >
                                → Reviewing
                              </button>
                            )}
                            {col === "reviewing" && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(item.id, "developing")}
                                className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px]"
                              >
                                → Developing
                              </button>
                            )}
                            {col === "developing" && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(item.id, "ready")}
                                className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]"
                              >
                                → Ready
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MIND MAP VIEW */}
        {viewMode === "mindmap" && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Peta Konsep & Relasi Ide</h3>
                <p className="text-xs text-slate-400">
                  Klik ide untuk mengembangkan atau buka{" "}
                  <Link href="/forge/graph" className="text-orange-400 underline">
                    Mind Map & Knowledge Graph interaktif penuh
                  </Link>
                  .
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredIdeas.map((idea) => {
                const rels = data.ideaRelationships.filter(
                  (r) => r.sourceIdeaId === idea.id || r.targetId === idea.id
                );
                return (
                  <div
                    key={idea.id}
                    onClick={() => {
                      setSelectedId(idea.id);
                      setViewMode("list");
                    }}
                    className="rounded-2xl border border-slate-800 bg-slate-950/70 hover:border-orange-500/50 p-4 space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{idea.title}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded border ${IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.badge || ""}`}>
                        {IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.label || idea.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">
                      {idea.proposedSolution || idea.description}
                    </p>
                    <div className="text-[10px] text-slate-500 flex items-center gap-2">
                      <Link2 className="w-3 h-3 text-orange-400" />
                      <span>{rels.length} hubungan ide</span>
                      {idea.convertedProjectId && (
                        <span className="text-emerald-400">• Terhubung Proyek</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LIST + DETAIL SPLIT */}
        {viewMode === "list" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left List */}
            <div className="lg:col-span-5 space-y-2">
              {filteredIdeas.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                  Belum ada ide sesuai filter. Gunakan Quick Capture di atas!
                </div>
              ) : (
                filteredIdeas.map((idea) => {
                  const active = idea.id === selectedId;
                  return (
                    <button
                      key={idea.id}
                      type="button"
                      onClick={() => setSelectedId(idea.id)}
                      className={`w-full text-left rounded-2xl border p-3.5 space-y-1.5 transition cursor-pointer ${
                        active
                          ? "bg-slate-900 border-orange-500/50 shadow-lg"
                          : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-white leading-snug">
                          {idea.title}
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded border shrink-0 ${
                            IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.badge || ""
                          }`}
                        >
                          {IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.label || idea.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2">
                        {idea.description || idea.rawInput}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                        <span>{idea.category || "Inbox"}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded border ${
                            PRIORITY_META[idea.priority as ForgePriority]?.badge || ""
                          }`}
                        >
                          {idea.priority}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Detail & Development Editor */}
            <div className="lg:col-span-7">
              {!editForm ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-xs text-slate-500">
                  Pilih salah satu ide di kiri untuk mengembangkan detail, risiko, relasi, atau konversi ke Proyek.
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
                  {/* Action Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-mono text-slate-400">{editForm.id}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setAiPanelOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>AI Develop</span>
                      </button>
                      {editForm.convertedProjectId ? (
                        <Link
                          href={`/forge/projects?id=${editForm.convertedProjectId}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Lihat Proyek</span>
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConvertName(editForm.title);
                            setConvertNextAction(`Rancang prototipe awal: ${editForm.title}`);
                            setConvertOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Convert to Project</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteIdea(editForm.id)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Hapus / Arsipkan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Metadata & Lifecycle */}
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-bold text-white"
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-[10px] text-slate-400">Lifecycle Status</label>
                        <select
                          value={editForm.status}
                          onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        >
                          {(Object.keys(IDEA_STATUS_META) as ForgeIdeaStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {IDEA_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Prioritas</label>
                        <select
                          value={editForm.priority}
                          onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Potential (1-5)</label>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={editForm.potential || 3}
                          onChange={(e) =>
                            setEditForm({ ...editForm, potential: Number(e.target.value) })
                          }
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Feasibility (1-5)</label>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={editForm.feasibility || 3}
                          onChange={(e) =>
                            setEditForm({ ...editForm, feasibility: Number(e.target.value) })
                          }
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[10px] text-slate-400">Kategori</label>
                        <input
                          type="text"
                          value={editForm.category || ""}
                          onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Estimasi Effort</label>
                        <select
                          value={editForm.estimatedEffort || "medium"}
                          onChange={(e) =>
                            setEditForm({ ...editForm, estimatedEffort: e.target.value })
                          }
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="xs">XS (&lt; 2 jam)</option>
                          <option value="s">S (1-2 hari)</option>
                          <option value="medium">M (1 minggu)</option>
                          <option value="l">L (2-4 minggu)</option>
                          <option value="xl">XL (&gt; 1 bulan)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">Tags (pisahkan koma)</label>
                        <input
                          type="text"
                          value={editForm.tagsText || ""}
                          onChange={(e) => setEditForm({ ...editForm, tagsText: e.target.value })}
                          className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400">Problem Statement</label>
                      <textarea
                        rows={2}
                        value={editForm.problemStatement || ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, problemStatement: e.target.value })
                        }
                        placeholder="Masalah nyata yang ingin dipecahkan..."
                        className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400">Proposed Solution & Deskripsi</label>
                      <textarea
                        rows={2}
                        value={editForm.proposedSolution || ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, proposedSolution: e.target.value })
                        }
                        placeholder="Pendekatan solusi teknis / komponen..."
                        className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>

                    {/* Features & Risks */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-slate-200">Fitur Utama</div>
                        <div className="space-y-1">
                          {editForm.features.map((f: string, idx: number) => (
                            <div key={idx} className="flex items-start justify-between gap-2 text-xs text-slate-300 min-w-0">
                              <span className="break-words min-w-0">• {f}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditForm({
                                    ...editForm,
                                    features: editForm.features.filter((_: any, i: number) => i !== idx),
                                  })
                                }
                                className="text-slate-500 hover:text-rose-400 shrink-0"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-1.5 min-w-0">
                          <input
                            type="text"
                            value={newFeature}
                            onChange={(e) => setNewFeature(e.target.value)}
                            placeholder="Tambah fitur..."
                            className="flex-1 w-full min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newFeature.trim()) return;
                              setEditForm({
                                ...editForm,
                                features: [...editForm.features, newFeature.trim()],
                              });
                              setNewFeature("");
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-xs text-white shrink-0"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-rose-300">Identifikasi Risiko</div>
                        <div className="space-y-1">
                          {editForm.risks.map((r: string, idx: number) => (
                            <div key={idx} className="flex items-start justify-between gap-2 text-xs text-slate-300 min-w-0">
                              <span className="break-words min-w-0">! {r}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditForm({
                                    ...editForm,
                                    risks: editForm.risks.filter((_: any, i: number) => i !== idx),
                                  })
                                }
                                className="text-slate-500 hover:text-rose-400 shrink-0"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-1.5 min-w-0">
                          <input
                            type="text"
                            value={newRisk}
                            onChange={(e) => setNewRisk(e.target.value)}
                            placeholder="Tambah risiko teknis..."
                            className="flex-1 w-full min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newRisk.trim()) return;
                              setEditForm({
                                ...editForm,
                                risks: [...editForm.risks, newRisk.trim()],
                              });
                              setNewRisk("");
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-xs text-white shrink-0"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* References & Idea Relationships */}
                    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                      <div className="text-[11px] font-bold text-slate-200">
                        Referensi & Link
                      </div>
                      {editForm.referencesList.map((ref: any, idx: number) => (
                        <div key={idx} className="flex items-start justify-between gap-2 text-xs text-sky-300 min-w-0">
                          <a href={ref.url} target="_blank" rel="noreferrer" className="hover:underline break-all min-w-0">
                            {ref.title} — {ref.url}
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm({
                                ...editForm,
                                referencesList: editForm.referencesList.filter((_: any, i: number) => i !== idx),
                              })
                            }
                            className="text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <div className="flex flex-col sm:flex-row gap-1.5 min-w-0">
                        <input
                          type="text"
                          value={newRefTitle}
                          onChange={(e) => setNewRefTitle(e.target.value)}
                          placeholder="Judul referensi"
                          className="flex-1 w-full min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={newRefUrl}
                          onChange={(e) => setNewRefUrl(e.target.value)}
                          placeholder="https://..."
                          className="flex-1 w-full min-w-0 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newRefTitle.trim() || !newRefUrl.trim()) return;
                            setEditForm({
                              ...editForm,
                              referencesList: [
                                ...editForm.referencesList,
                                { title: newRefTitle.trim(), url: newRefUrl.trim() },
                              ],
                            });
                            setNewRefTitle("");
                            setNewRefUrl("");
                          }}
                          className="px-3 py-1 rounded-lg bg-slate-800 text-xs text-white shrink-0"
                        >
                          Tambah Ref
                        </button>
                      </div>
                    </div>

                    {/* Idea Relationships */}
                    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                      <div className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                        <span>Idea Relationships</span>
                      </div>
                      {ideaRelations.length > 0 && (
                        <div className="space-y-1">
                          {ideaRelations.map((r) => {
                            const otherId = r.sourceIdeaId === editForm.id ? r.targetId : r.sourceIdeaId;
                            const other = data.ideas.find((i) => i.id === otherId);
                            return (
                              <div key={r.id} className="text-xs text-slate-300 flex flex-wrap items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-orange-300 shrink-0">
                                  {r.relationType}
                                </span>
                                <span className="break-words min-w-0">{other?.title || otherId}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-1.5 min-w-0">
                        <select
                          value={relType}
                          onChange={(e) => setRelType(e.target.value as ForgeIdeaRelationType)}
                          className="w-full sm:w-auto min-w-0 max-w-full rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                        >
                          <option value="related_to">Related to</option>
                          <option value="derived_from">Derived from</option>
                          <option value="alternative_to">Alternative to</option>
                          <option value="inspired_by">Inspired by</option>
                          <option value="solves_problem">Solves problem</option>
                          <option value="part_of">Part of</option>
                          <option value="depends_on">Depends on</option>
                        </select>
                        <select
                          value={relTargetId}
                          onChange={(e) => setRelTargetId(e.target.value)}
                          className="flex-1 w-full min-w-0 max-w-full rounded-lg bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white"
                        >
                          <option value="">Pilih ide terkait...</option>
                          {data.ideas
                            .filter((i) => i.id !== editForm.id)
                            .map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.title}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAddRelationship}
                          disabled={!relTargetId}
                          className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs text-white cursor-pointer shrink-0"
                        >
                          Hubungkan
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        onClick={handleSaveIdea}
                        className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Simpan Perubahan Ide
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Detailed Idea Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Entry Ide Terperinci</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDetailed} className="space-y-3">
              <input
                required
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Judul ide"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Deskripsi & konteks awal..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Kategori (Electronics, 3D Print)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as ForgePriority)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
                >
                  Simpan Ide
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Idea to Project Modal (PRD Section 5.1 & 9.3) */}
      {convertOpen && selectedIdea && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-white">Convert Idea to Project</h2>
                <p className="text-[11px] text-slate-400">
                  Data ide asli tetap disimpan & relasi traceability dicatat otomatis.
                </p>
              </div>
              <button type="button" onClick={() => setConvertOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConvertSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] text-slate-400">Nama Proyek Baru</label>
                <input
                  required
                  type="text"
                  value={convertName}
                  onChange={(e) => setConvertName(e.target.value)}
                  className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Template Proyek</label>
                <select
                  value={convertTemplate}
                  onChange={(e) => setConvertTemplate(e.target.value as ForgeProjectTemplate)}
                  className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {(Object.keys(PROJECT_TEMPLATE_META) as ForgeProjectTemplate[]).map((t) => (
                    <option key={t} value={t}>
                      {PROJECT_TEMPLATE_META[t].icon} {PROJECT_TEMPLATE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400">Next Action Awal Proyek</label>
                <input
                  required
                  type="text"
                  value={convertNextAction}
                  onChange={(e) => setConvertNextAction(e.target.value)}
                  className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-200">
                  Pilih Informasi yang Dibawa ke Proyek:
                </div>
                {[
                  { label: "Deskripsi & Catatan Awal", val: includeDescription, set: setIncludeDescription },
                  { label: "Problem Statement & Proposed Solution", val: includeSolution, set: setIncludeSolution },
                  { label: "Daftar Risiko ke Task Awal", val: includeRisks, set: setIncludeRisks },
                  { label: "Referensi ke Knowledge Library Proyek", val: includeReferences, set: setIncludeReferences },
                ].map((opt) => (
                  <label key={opt.label} className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => opt.set(e.target.checked)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConvertOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  {converting ? "Mengonversi..." : "Buat Proyek & Pertahankan Relasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
