"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import {
  ForgePriority,
  ForgeTaskStatus,
  PRIORITY_META,
  TASK_STATUS_META,
} from "@/lib/forge/types";
import {
  Plus,
  CheckCircle2,
  Target,
  Link2,
  Calendar,
  ListChecks,
  Trash2,
  X,
} from "lucide-react";

const TASK_STATUSES: ForgeTaskStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "blocked",
  "done",
];

export default function ForgeTasksPage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext } = useForge();

  const [viewMode, setViewMode] = useState<"list" | "kanban" | "calendar" | "timeline">("list");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);

  // New Task Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState<ForgePriority>("medium");
  const [status, setStatus] = useState<ForgeTaskStatus>("todo");
  const [isNextAction, setIsNextAction] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [dependsOnId, setDependsOnId] = useState("");
  const [relatedComponentId, setRelatedComponentId] = useState("");
  const [relatedDocumentId, setRelatedDocumentId] = useState("");
  const [relatedContentId, setRelatedContentId] = useState("");

  useEffect(() => {
    const projParam = searchParams.get("project");
    if (projParam) {
      setProjectFilter(projParam);
      setProjectId(projParam);
    }
    if (searchParams.get("new") === "1") setCreateOpen(true);
    setActiveContext({
      contextType: "task",
      contextId: projParam || null,
      label: "Task Execution Board",
    });
  }, [searchParams, setActiveContext]);

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const filteredTasks = useMemo(() => {
    return data.tasks.filter((t) => {
      if (projectFilter !== "all" && t.projectId !== projectFilter) return false;
      return true;
    });
  }, [data.tasks, projectFilter]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/forge/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || null,
        projectId: projectId || null,
        priority,
        status,
        isNextAction,
        dueDate: dueDate || null,
        dependencies: dependsOnId ? [{ taskId: dependsOnId, type: "depends_on" }] : [],
        relatedComponentId: relatedComponentId || null,
        relatedDocumentId: relatedDocumentId || null,
        relatedContentId: relatedContentId || null,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setTitle("");
      setDescription("");
      setIsNextAction(false);
      setDependsOnId("");
      setCreateOpen(false);
      showToast("Task ditambahkan.");
      await refresh();
    } else {
      showToast(json.error || "Gagal menambah task.");
    }
  };

  const handleUpdateTask = async (taskId: string, patch: Record<string, any>) => {
    const res = await fetch(`/api/forge/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (json.success) {
      showToast("Task diperbarui.");
      await refresh();
    } else {
      showToast(json.error || "Gagal memperbarui task.");
    }
  };

  const handleToggleChecklistItem = async (task: any, itemId: string) => {
    const list = Array.isArray(task.checklist) ? task.checklist : [];
    const nextList = list.map((c: any) =>
      c.id === itemId ? { ...c, done: !c.done } : c
    );
    await handleUpdateTask(task.id, { checklist: nextList });
  };

  return (
    <ForgeShell
      title="Task Execution"
      subtitle="List, Kanban, Calendar & Timeline — kelola dependencies, checklist, dan aturan Next Action."
    >
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            {(["list", "kanban", "calendar", "timeline"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  viewMode === m
                    ? "bg-orange-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Proyek</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `${p.code} — ` : ""}{p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Task Baru</span>
            </button>
          </div>
        </div>

        {/* LIST VIEW */}
        {viewMode === "list" && (
          <div className="space-y-2">
            {filteredTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                Belum ada task pada filter ini.
              </div>
            ) : (
              filteredTasks.map((t) => {
                const proj = t.projectId ? projectMap.get(t.projectId) : null;
                const deps = Array.isArray(t.dependencies) ? t.dependencies : [];
                const checks = Array.isArray(t.checklist) ? t.checklist : [];
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateTask(t.id, {
                                status: t.status === "done" ? "todo" : "done",
                              })
                            }
                            className={`cursor-pointer ${
                              t.status === "done" ? "text-emerald-400" : "text-slate-500 hover:text-emerald-400"
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <span
                            className={`text-sm font-bold ${
                              t.status === "done" ? "line-through text-slate-500" : "text-white"
                            }`}
                          >
                            {t.title}
                          </span>
                          {t.isNextAction && (
                            <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-500/40 text-orange-300 text-[10px] font-bold">
                              ★ Next Action
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded border ${
                              PRIORITY_META[t.priority as ForgePriority]?.badge || ""
                            }`}
                          >
                            {t.priority}
                          </span>
                        </div>
                        {t.description && (
                          <p className="text-xs text-slate-400 pl-6">{t.description}</p>
                        )}
                        <div className="flex items-center gap-3 pl-6 text-[11px] text-slate-500 flex-wrap">
                          <span>{proj ? `${proj.code || ""} ${proj.name}` : "Personal Task"}</span>
                          {t.dueDate && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(t.dueDate).toLocaleDateString("id-ID")}
                            </span>
                          )}
                          {deps.length > 0 && (
                            <span className="flex items-center gap-1 text-amber-400">
                              <Link2 className="w-3 h-3" />
                              {deps.length} dependency
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {t.status !== "done" && t.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateTask(t.id, { isNextAction: !t.isNextAction })
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              t.isNextAction
                                ? "bg-orange-600/20 border-orange-500 text-orange-300"
                                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                            }`}
                            title="Jadikan Next Action Proyek"
                          >
                            <Target className="w-3.5 h-3.5 inline mr-1" />
                            Next Action
                          </button>
                        )}
                        <select
                          value={t.status}
                          onChange={(e) => handleUpdateTask(t.id, { status: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-white"
                        >
                          {(Object.keys(TASK_STATUS_META) as ForgeTaskStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {TASK_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/forge/tasks/${t.id}`, { method: "DELETE" });
                            showToast("Task dihapus.");
                            await refresh();
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {checks.length > 0 && (
                      <div className="pl-6 pt-1 space-y-1">
                        <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                          <ListChecks className="w-3 h-3" /> Checklist
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {checks.map((c: any) => (
                            <label
                              key={c.id}
                              className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(c.done)}
                                onChange={() => handleToggleChecklistItem(t, c.id)}
                              />
                              <span className={c.done ? "line-through text-slate-500" : ""}>
                                {c.text}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* KANBAN VIEW */}
        {viewMode === "kanban" && (
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {TASK_STATUSES.map((st) => {
              const items = filteredTasks.filter((t) => t.status === st);
              return (
                <div
                  key={st}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3 space-y-2.5 min-h-[300px]"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <span className="text-xs font-bold text-white">
                      {TASK_STATUS_META[st].label}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 space-y-2"
                      >
                        <div className="text-xs font-semibold text-white">{t.title}</div>
                        {t.isNextAction && (
                          <div className="text-[10px] font-bold text-orange-400">★ Next Action</div>
                        )}
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] text-slate-500">
                            {t.projectId ? projectMap.get(t.projectId)?.code || "Proj" : "Personal"}
                          </span>
                          <select
                            value={t.status}
                            onChange={(e) => handleUpdateTask(t.id, { status: e.target.value })}
                            className="rounded bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            {TASK_STATUSES.map((opt) => (
                              <option key={opt} value={opt}>
                                {TASK_STATUS_META[opt].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CALENDAR VIEW */}
        {viewMode === "calendar" && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Kalender Deadline Task</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTasks
                .slice()
                .sort((a, b) => {
                  const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
                  const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
                  return da - db;
                })
                .map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-1.5"
                  >
                    <div className="text-[11px] font-mono text-orange-400">
                      {t.dueDate
                        ? new Date(t.dueDate).toLocaleDateString("id-ID", {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Tanpa Tanggal"}
                    </div>
                    <div className="text-xs font-bold text-white">{t.title}</div>
                    <div className="text-[10px] text-slate-400">
                      {TASK_STATUS_META[t.status as ForgeTaskStatus]?.label} •{" "}
                      {t.projectId ? projectMap.get(t.projectId)?.name : "Personal"}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* TIMELINE VIEW */}
        {viewMode === "timeline" && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Timeline Eksekusi & Estimasi Durasi</h3>
            <div className="space-y-2.5">
              {filteredTasks.map((t) => {
                const estPct = Math.min(100, Math.max(15, ((t.estimatedMinutes || 60) / 180) * 100));
                return (
                  <div key={t.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200 font-medium truncate">
                        {t.title} {t.isNextAction ? "★" : ""}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {t.estimatedMinutes ? `${t.estimatedMinutes} mnt` : "60 mnt est"} •{" "}
                        {t.status}
                      </span>
                    </div>
                    <div className="h-3 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-lg ${
                          t.status === "done"
                            ? "bg-emerald-500"
                            : t.isNextAction
                            ? "bg-orange-500"
                            : "bg-indigo-500"
                        }`}
                        style={{ width: `${estPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Buat Task Engineering Baru</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul langkah kerja..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Catatan atau kriteria selesai..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="">Tanpa Proyek</option>
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ForgePriority)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ForgeTaskStatus)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {TASK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {TASK_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={dependsOnId}
                  onChange={(e) => setDependsOnId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                >
                  <option value="">Depends on task (opsional)</option>
                  {data.tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <select
                  value={relatedComponentId}
                  onChange={(e) => setRelatedComponentId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                >
                  <option value="">Terkait Komponen (opsional)</option>
                  {data.components.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={relatedDocumentId}
                  onChange={(e) => setRelatedDocumentId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                >
                  <option value="">Terkait Knowledge Doc (opsional)</option>
                  {data.knowledgeDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
                <select
                  value={relatedContentId}
                  onChange={(e) => setRelatedContentId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                >
                  <option value="">Terkait Konten (opsional)</option>
                  {data.contentPieces.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-orange-300">
                <input
                  type="checkbox"
                  checked={isNextAction}
                  onChange={(e) => setIsNextAction(e.target.checked)}
                />
                <span>Tetapkan sebagai Next Action aktif proyek</span>
              </label>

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
                  Simpan Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
