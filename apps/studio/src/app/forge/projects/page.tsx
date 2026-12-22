"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import {
  ForgePriority,
  ForgeProjectStatus,
  ForgeProjectTemplate,
  PROJECT_STATUS_META,
  PROJECT_TEMPLATE_META,
  TASK_STATUS_META,
  ForgeTaskStatus,
  formatCurrencyIDR,
} from "@/lib/forge/types";
import {
  Plus,
  Sparkles,
  Flag,
  CheckCircle2,
  Circle,
  Target,
  Layers,
  BookOpen,
  FlaskConical,
  Film,
  Archive,
  X,
  ExternalLink,
} from "lucide-react";

export default function ForgeProjectsPage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);

  // Create form
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newObjectives, setNewObjectives] = useState("");
  const [newTemplate, setNewTemplate] = useState<ForgeProjectTemplate>("electronics");
  const [newPriority, setNewPriority] = useState<ForgePriority>("high");

  // Milestone inline add
  const [msTitle, setMsTitle] = useState("");
  const [msDue, setMsDue] = useState("");

  // Quick Next Action Task select
  const [nextTaskId, setNextTaskId] = useState("");

  useEffect(() => {
    const paramId = searchParams.get("id");
    if (searchParams.get("new") === "1") setCreateOpen(true);
    if (paramId) setSelectedId(paramId);
    else if (!selectedId && data.projects.length > 0) setSelectedId(data.projects[0].id);
  }, [searchParams, data.projects, selectedId]);

  const selectedProject = useMemo(
    () => data.projects.find((p) => p.id === selectedId) || null,
    [data.projects, selectedId]
  );

  useEffect(() => {
    if (selectedProject) {
      setNextTaskId(selectedProject.nextActionTaskId || "");
      setActiveContext({
        contextType: "project",
        contextId: selectedProject.id,
        label: `Project: ${selectedProject.name}`,
      });
    }
  }, [selectedProject, setActiveContext]);

  const filteredProjects = useMemo(() => {
    return data.projects.filter((p) => {
      if (statusFilter === "all") return !p.isArchived;
      return p.status === statusFilter;
    });
  }, [data.projects, statusFilter]);

  const projMilestones = useMemo(
    () =>
      data.milestones
        .filter((m) => m.projectId === selectedId)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [data.milestones, selectedId]
  );

  const projTasks = useMemo(
    () => data.tasks.filter((t) => t.projectId === selectedId),
    [data.tasks, selectedId]
  );

  const openProjTasks = useMemo(
    () => projTasks.filter((t) => t.status !== "done" && t.status !== "cancelled"),
    [projTasks]
  );

  const projBom = useMemo(
    () => data.bomItems.filter((b) => b.projectId === selectedId),
    [data.bomItems, selectedId]
  );

  const bomEstimated = useMemo(
    () =>
      projBom.reduce(
        (sum, b) =>
          b.itemType === "component"
            ? sum + Number(b.requiredQty || 0) * Number(b.estimatedUnitPrice || 0)
            : sum,
        0
      ),
    [projBom]
  );

  const bomActual = useMemo(
    () =>
      projBom.reduce(
        (sum, b) =>
          b.itemType === "component"
            ? sum + Number(b.actualUsedQty || 0) * Number(b.actualUnitPrice || 0)
            : sum,
        0
      ),
    [projBom]
  );

  const projDocs = useMemo(
    () => data.knowledgeDocs.filter((d) => d.projectId === selectedId),
    [data.knowledgeDocs, selectedId]
  );

  const projExperiments = useMemo(
    () => data.experiments.filter((e) => e.projectId === selectedId),
    [data.experiments, selectedId]
  );

  const projContents = useMemo(
    () => data.contentPieces.filter((c) => c.projectId === selectedId),
    [data.contentPieces, selectedId]
  );

  const originalIdea = useMemo(
    () =>
      selectedProject?.originalIdeaId
        ? data.ideas.find((i) => i.id === selectedProject.originalIdeaId)
        : null,
    [data.ideas, selectedProject]
  );

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await fetch("/api/forge/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim(),
        description: newDesc.trim() || null,
        objectives: newObjectives.trim() || null,
        template: newTemplate,
        priority: newPriority,
        status: "active",
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewName("");
      setNewDesc("");
      setNewObjectives("");
      setCreateOpen(false);
      setSelectedId(json.data.id);
      showToast(json.notice || `Proyek ${json.data.code} berhasil dibuat.`);
      await refresh();
    } else {
      showToast(json.error || "Gagal membuat proyek.");
    }
  };

  const handleUpdateProject = async (patch: Record<string, any>) => {
    if (!selectedProject) return;
    const res = await fetch(`/api/forge/projects/${selectedProject.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (json.success) {
      showToast("Proyek diperbarui.");
      await refresh();
    } else {
      showToast(json.error || "Gagal memperbarui proyek.");
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !msTitle.trim()) return;
    const res = await fetch(`/api/forge/projects/${selectedProject.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_milestone",
        title: msTitle.trim(),
        dueDate: msDue || null,
        sortOrder: projMilestones.length,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setMsTitle("");
      setMsDue("");
      showToast("Milestone ditambahkan.");
      await refresh();
    }
  };

  const handleToggleMilestone = async (ms: any) => {
    if (!selectedProject) return;
    const nextStatus = ms.status === "completed" ? "in_progress" : "completed";
    const res = await fetch(`/api/forge/projects/${selectedProject.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_milestone",
        milestoneId: ms.id,
        status: nextStatus,
      }),
    });
    const json = await res.json();
    if (json.success) await refresh();
  };

  return (
    <ForgeShell
      title="Projects — Command Center"
      subtitle="Project → Milestone → Task → BOM, Experiments, Knowledge & Content dalam satu kendali."
    >
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {(["all", "draft", "planning", "active", "on_hold", "completed", "archived"] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                    statusFilter === st
                      ? "bg-orange-600 border-orange-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {st === "all" ? "Semua Aktif" : PROJECT_STATUS_META[st].label}
                </button>
              )
            )}
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Proyek Baru (Template)</span>
          </button>
        </div>

        {/* Split View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Project List */}
          <div className="lg:col-span-4 space-y-2.5">
            {filteredProjects.map((proj) => {
              const active = proj.id === selectedId;
              const tpl =
                PROJECT_TEMPLATE_META[proj.template as ForgeProjectTemplate] ||
                PROJECT_TEMPLATE_META.custom;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setSelectedId(proj.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 space-y-2 transition cursor-pointer ${
                    active
                      ? "bg-slate-900 border-orange-500/50 shadow-lg"
                      : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-slate-400">
                      {tpl.icon} {proj.code || "PROJ"}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded border ${
                        PROJECT_STATUS_META[proj.status as ForgeProjectStatus]?.badge || ""
                      }`}
                    >
                      {PROJECT_STATUS_META[proj.status as ForgeProjectStatus]?.label || proj.status}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-white">{proj.name}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-1">
                    Next: {proj.nextActionText || "Belum ada Next Action"}
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${proj.progress}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Project Command Center Detail */}
          <div className="lg:col-span-8">
            {!selectedProject ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-xs text-slate-500">
                Pilih proyek untuk membuka Project Command Center.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-5">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-orange-300">
                        {selectedProject.code}
                      </span>
                      <span className="text-xs text-slate-400">
                        {PROJECT_TEMPLATE_META[selectedProject.template as ForgeProjectTemplate]?.label ||
                          selectedProject.template}
                      </span>
                      {originalIdea && (
                        <Link
                          href={`/forge/ideas?id=${originalIdea.id}`}
                          className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1"
                        >
                          <span>Dari Ide: {originalIdea.title}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-white">{selectedProject.name}</h2>
                    <p className="text-xs text-slate-400">
                      {selectedProject.description || selectedProject.objectives}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={selectedProject.status}
                      onChange={(e) => handleUpdateProject({ status: e.target.value })}
                      className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
                    >
                      {(Object.keys(PROJECT_STATUS_META) as ForgeProjectStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {PROJECT_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setAiPanelOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI Plan</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/forge/projects/${selectedProject.id}`, {
                          method: "DELETE",
                        });
                        showToast("Proyek diarsipkan.");
                        await refresh();
                      }}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-amber-300 hover:bg-slate-800 cursor-pointer"
                      title="Arsipkan Proyek"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress + Next Action Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="min-w-0 overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <Target className="w-4 h-4 shrink-0" />
                      <span>Next Action Proyek</span>
                    </div>
                    <p className="text-xs text-white font-medium break-words">
                      {selectedProject.nextActionText || "Belum ditentukan."}
                    </p>
                    <div className="flex gap-2 min-w-0">
                      <select
                        value={nextTaskId}
                        onChange={(e) => {
                          setNextTaskId(e.target.value);
                          if (e.target.value) {
                            handleUpdateProject({ nextActionTaskId: e.target.value });
                          }
                        }}
                        className="w-full min-w-0 max-w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-[11px] text-slate-200"
                      >
                        <option value="">Pilih task aktif sebagai Next Action...</option>
                        {openProjTasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} ({t.status})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">Progress & Scope</span>
                      <span className="font-mono text-emerald-400 font-bold">
                        {selectedProject.progress}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${selectedProject.progress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">
                      {selectedProject.scope || "Scope belum diisi."}
                    </p>
                  </div>
                </div>

                {/* Connected Modules Summary Cards (Detail stays on dedicated module pages) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <Link
                    href={`/forge/bom?project=${selectedProject.id}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-orange-500/40 p-3 space-y-1 transition"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Layers className="w-3.5 h-3.5 text-orange-400" />
                      <span>BOM Summary</span>
                    </div>
                    <div className="text-xs font-bold text-white font-mono">
                      Est: {formatCurrencyIDR(bomEstimated)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Act: {formatCurrencyIDR(bomActual)}
                    </div>
                  </Link>

                  <Link
                    href={`/forge/tasks?project=${selectedProject.id}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-sky-500/40 p-3 space-y-1 transition"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Open Tasks</span>
                    </div>
                    <div className="text-xs font-bold text-white font-mono">
                      {openProjTasks.length} Open / {projTasks.length} Total
                    </div>
                    <div className="text-[10px] text-sky-400">Buka Task Board →</div>
                  </Link>

                  <Link
                    href="/forge/experiments"
                    className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-rose-500/40 p-3 space-y-1 transition"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <FlaskConical className="w-3.5 h-3.5 text-rose-400" />
                      <span>Experiments</span>
                    </div>
                    <div className="text-xs font-bold text-white font-mono">
                      {projExperiments.length} Uji Lab
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {projExperiments.filter((e) => e.status === "passed").length} Passed
                    </div>
                  </Link>

                  <Link
                    href="/forge/content"
                    className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-purple-500/40 p-3 space-y-1 transition"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Film className="w-3.5 h-3.5 text-purple-400" />
                      <span>Content & Docs</span>
                    </div>
                    <div className="text-xs font-bold text-white font-mono">
                      {projContents.length} Konten • {projDocs.length} Docs
                    </div>
                    <div className="text-[10px] text-purple-300">Buka Content Hub →</div>
                  </Link>
                </div>

                {/* Milestones */}
                <div className="min-w-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Flag className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Milestones ({projMilestones.length})</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {projMilestones.map((ms) => (
                      <div
                        key={ms.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs min-w-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleMilestone(ms)}
                          className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1"
                        >
                          {ms.status === "completed" ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <span
                            className={
                              ms.status === "completed"
                                ? "line-through text-slate-500 break-words"
                                : "text-slate-100 break-words"
                            }
                          >
                            {ms.title}
                          </span>
                        </button>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {ms.dueDate
                            ? new Date(ms.dueDate).toLocaleDateString("id-ID")
                            : ms.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddMilestone} className="flex flex-col sm:flex-row gap-2 min-w-0">
                    <input
                      type="text"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      placeholder="Tambah milestone baru..."
                      className="flex-1 w-full min-w-0 rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="date"
                      value={msDue}
                      onChange={(e) => setMsDue(e.target.value)}
                      className="w-full sm:w-auto min-w-0 rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-300"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer shrink-0"
                    >
                      + Milestone
                    </button>
                  </form>
                </div>

                {/* Linked Tasks & Knowledge Quick List */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>Daftar Task Terkait</span>
                      <Link
                        href={`/forge/tasks?project=${selectedProject.id}&new=1`}
                        className="text-[11px] text-orange-400 hover:underline"
                      >
                        + Tambah Task
                      </Link>
                    </div>
                    {projTasks.slice(0, 5).map((t) => (
                      <div key={t.id} className="flex items-center justify-between text-xs text-slate-300">
                        <span className="truncate">{t.title}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded border shrink-0 ${
                            TASK_STATUS_META[t.status as ForgeTaskStatus]?.badge || ""
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-purple-400" />
                        <span>Knowledge Terkait</span>
                      </span>
                      <Link href="/forge/knowledge" className="text-[11px] text-purple-300 hover:underline">
                        Library →
                      </Link>
                    </div>
                    {projDocs.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada dokumen spesifik proyek.</p>
                    ) : (
                      projDocs.map((d) => (
                        <Link
                          key={d.id}
                          href={`/forge/knowledge?id=${d.id}`}
                          className="block text-xs text-slate-300 hover:text-white truncate"
                        >
                          • {d.title} (v{d.version})
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Buat Proyek Engineering Baru</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3">
              <input
                required
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama proyek (contoh: Controller Brushless CNC v2)"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newTemplate}
                  onChange={(e) => setNewTemplate(e.target.value as ForgeProjectTemplate)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {(Object.keys(PROJECT_TEMPLATE_META) as ForgeProjectTemplate[]).map((t) => (
                    <option key={t} value={t}>
                      {PROJECT_TEMPLATE_META[t].icon} {PROJECT_TEMPLATE_META[t].label}
                    </option>
                  ))}
                </select>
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
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Deskripsi singkat..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={newObjectives}
                onChange={(e) => setNewObjectives(e.target.value)}
                placeholder="Objectives / Target keberhasilan..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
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
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
                >
                  Buat Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
