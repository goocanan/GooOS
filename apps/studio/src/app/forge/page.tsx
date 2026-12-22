"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import {
  DEFAULT_DASHBOARD_WIDGETS,
  ForgeDashboardWidgetPref,
  IDEA_STATUS_META,
  PROJECT_STATUS_META,
  TASK_STATUS_META,
  ForgeIdeaStatus,
  ForgeProjectStatus,
  ForgeTaskStatus,
} from "@/lib/forge/types";
import {
  ArrowRight,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  Clock,
  Lightbulb,
  FolderKanban,
  Target,
  Activity,
  Flag,
  EyeOff,
  Eye,
  ArrowUp,
  ArrowDown,
  Zap,
} from "lucide-react";

export default function ForgeDashboardPage() {
  const {
    data,
    loading,
    showToast,
    refresh,
    setActiveContext,
    setQuickCaptureOpen,
    setAiPanelOpen,
  } = useForge();

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [widgets, setWidgets] = useState<ForgeDashboardWidgetPref[]>(DEFAULT_DASHBOARD_WIDGETS);
  const [savingWidgets, setSavingWidgets] = useState(false);

  useEffect(() => {
    setActiveContext({
      contextType: "global",
      contextId: null,
      label: "Dashboard — Personal Command Center",
    });
  }, [setActiveContext]);

  useEffect(() => {
    if (Array.isArray(data.preferences?.dashboardWidgets)) {
      setWidgets([...data.preferences.dashboardWidgets].sort((a, b) => a.order - b.order));
    }
  }, [data.preferences]);

  const activeProjects = useMemo(
    () => data.projects.filter((p) => p.status === "active" && !p.isArchived),
    [data.projects]
  );

  const pendingIdeas = useMemo(
    () =>
      data.ideas.filter(
        (i) => ["inbox", "reviewing", "developing"].includes(i.status) && !i.isArchived
      ),
    [data.ideas]
  );

  const openTasks = useMemo(
    () => data.tasks.filter((t) => !["done", "cancelled"].includes(t.status)),
    [data.tasks]
  );

  const nextActionTasks = useMemo(
    () =>
      openTasks.filter((t) => t.isNextAction),
    [openTasks]
  );

  // PRD 4.2 rule: max 1–3 active recommendations
  const visibleAiSuggestions = useMemo(
    () =>
      data.aiSuggestions
        .filter((s) => s.status === "active")
        .slice(0, 3),
    [data.aiSuggestions]
  );

  const upcomingMilestones = useMemo(
    () =>
      data.milestones
        .filter((m) => m.status !== "completed")
        .sort((a, b) => {
          const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
          const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
          return da - db;
        })
        .slice(0, 5),
    [data.milestones]
  );

  const saveWidgetPreferences = async (nextWidgets: ForgeDashboardWidgetPref[]) => {
    setWidgets(nextWidgets);
    setSavingWidgets(true);
    try {
      const res = await fetch("/api/forge/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboardWidgets: nextWidgets }),
      });
      const json = await res.json();
      if (json.success) {
        showToast("Preferensi layout dashboard disimpan.");
        await refresh();
      } else {
        showToast(json.error || "Gagal menyimpan preferensi widget.");
      }
    } catch {
      showToast("Gagal menyimpan widget.");
    } finally {
      setSavingWidgets(false);
    }
  };

  const toggleWidgetVisible = (id: string) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    saveWidgetPreferences(next);
  };

  const cycleWidgetSize = (id: string) => {
    const order: Array<"sm" | "md" | "lg"> = ["sm", "md", "lg"];
    const next: ForgeDashboardWidgetPref[] = widgets.map((w) => {
      if (w.id !== id) return w;
      const idx = order.indexOf(w.size);
      const nextSize = order[(idx + 1) % order.length] ?? "md";
      return { ...w, size: nextSize };
    });
    saveWidgetPreferences(next);
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    const reordered = copy.map((w, i) => ({ ...w, order: i }));
    saveWidgetPreferences(reordered);
  };

  const handleSuggestionAction = async (
    suggestionId: string,
    status: "dismissed" | "snoozed" | "applied"
  ) => {
    try {
      const res = await fetch("/api/forge/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "suggestion_status", suggestionId, status }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(
          status === "dismissed"
            ? "Rekomendasi disembunyikan."
            : status === "snoozed"
            ? "Rekomendasi ditunda 24 jam."
            : "Rekomendasi ditandai selesai."
        );
        await refresh();
      }
    } catch {}
  };

  const quickCompleteTask = async (taskId: string) => {
    try {
      const res = await fetch(`/api/forge/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "done" }),
      });
      const json = await res.json();
      if (json.success) {
        showToast("Task diselesaikan!");
        await refresh();
      }
    } catch {}
  };

  const projectById = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const nextActionCoverage = useMemo(() => {
    if (activeProjects.length === 0) return 100;
    const covered = activeProjects.filter(
      (p) => Boolean(p.nextActionTaskId) || Boolean(p.nextActionText)
    ).length;
    return Math.round((covered / activeProjects.length) * 100);
  }, [activeProjects]);

  const sizeClass = (size: "sm" | "md" | "lg") => {
    if (size === "lg") return "lg:col-span-2";
    return "lg:col-span-1";
  };

  return (
    <ForgeShell
      title="Personal Command Center"
      subtitle="From Ideas to Execution — Capture → Develop → Connect → Prioritize → Plan → Execute → Document → Share"
    >
      <div className="space-y-5">
        {/* Summary Strip & Customize Toggle */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
            <Link
              href="/forge/ideas"
              className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 hover:border-slate-700 transition"
            >
              <div className="text-[11px] text-slate-400">Pending Ideas</div>
              <div className="text-xl font-bold text-white font-mono mt-0.5">
                {pendingIdeas.length}
              </div>
              <div className="text-[10px] text-amber-400">Inbox & Developing</div>
            </Link>
            <Link
              href="/forge/projects"
              className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 hover:border-slate-700 transition"
            >
              <div className="text-[11px] text-slate-400">Active Projects</div>
              <div className="text-xl font-bold text-white font-mono mt-0.5">
                {activeProjects.length}
              </div>
              <div className="text-[10px] text-emerald-400">
                Next Action {nextActionCoverage}% terisi
              </div>
            </Link>
            <Link
              href="/forge/tasks"
              className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 hover:border-slate-700 transition"
            >
              <div className="text-[11px] text-slate-400">Open Tasks</div>
              <div className="text-xl font-bold text-white font-mono mt-0.5">
                {openTasks.length}
              </div>
              <div className="text-[10px] text-sky-400">
                {nextActionTasks.length} Next Actions aktif
              </div>
            </Link>
            <Link
              href="/forge/ai"
              className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 hover:border-slate-700 transition"
            >
              <div className="text-[11px] text-slate-400">AI Approval Queue</div>
              <div className="text-xl font-bold text-white font-mono mt-0.5">
                {data.aiProposals.filter((p) => p.status === "pending").length}
              </div>
              <div className="text-[10px] text-indigo-400">100% butuh review user</div>
            </Link>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Tangkap Ide</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                customizeOpen
                  ? "bg-slate-800 border-orange-500/40 text-orange-300"
                  : "bg-slate-950 border-slate-800 text-slate-300 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Atur Widget</span>
            </button>
          </div>
        </div>

        {/* Dashboard Widget Customizer */}
        {customizeOpen && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white">
                Kustomisasi Widget Dashboard (Urutan, Visibilitas, Ukuran)
              </div>
              {savingWidgets && (
                <span className="text-[11px] text-slate-400">Menyimpan...</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {widgets.map((w, idx) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleWidgetVisible(w.id)}
                    className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                  >
                    {w.visible ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className={w.visible ? "text-slate-100 break-words" : "text-slate-500 line-through break-words"}>
                      {w.label}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => cycleWidgetSize(w.id)}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300 cursor-pointer"
                      title="Ubah Ukuran"
                    >
                      {w.size.toUpperCase()}
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, -1)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, 1)}
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Memuat workspace GooForge...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {widgets
              .filter((w) => w.visible)
              .map((w) => {
                if (w.id === "focus_today") {
                  const priorityTasks = openTasks
                    .filter((t) => t.priority === "critical" || t.priority === "high" || t.isNextAction)
                    .slice(0, 4);
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-orange-400" />
                          <h2 className="text-sm font-bold text-white">Focus Today</h2>
                        </div>
                        <Link href="/forge/tasks" className="text-[11px] text-slate-400 hover:text-white">
                          Semua Task →
                        </Link>
                      </div>
                      {priorityTasks.length === 0 ? (
                        <p className="text-xs text-slate-500">Tidak ada task prioritas tinggi hari ini.</p>
                      ) : (
                        <div className="space-y-2">
                          {priorityTasks.map((t) => {
                            const proj = t.projectId ? projectById.get(t.projectId) : null;
                            return (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => quickCompleteTask(t.id)}
                                    className="text-slate-500 hover:text-emerald-400 cursor-pointer"
                                    title="Tandai Done"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-100 break-words">
                                      {t.title}
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2">
                                      <span>{proj ? proj.name : "Tanpa Proyek"}</span>
                                      {t.isNextAction && (
                                        <span className="text-orange-400 font-bold">• Next Action</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded border shrink-0 ${
                                    TASK_STATUS_META[t.status as ForgeTaskStatus]?.badge || ""
                                  }`}
                                >
                                  {TASK_STATUS_META[t.status as ForgeTaskStatus]?.label || t.status}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                }

                if (w.id === "next_actions") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ArrowRight className="w-4 h-4 text-emerald-400" />
                          <h2 className="text-sm font-bold text-white">Next Actions per Proyek</h2>
                        </div>
                        <Link href="/forge/projects" className="text-[11px] text-slate-400 hover:text-white">
                          Kelola →
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {activeProjects.length === 0 ? (
                          <p className="text-xs text-slate-500">Belum ada proyek aktif.</p>
                        ) : (
                          activeProjects.map((p) => (
                            <Link
                              key={p.id}
                              href={`/forge/projects?id=${p.id}`}
                              className="block rounded-xl border border-slate-800/80 bg-slate-950/60 hover:border-emerald-500/40 p-2.5 transition"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white break-words">
                                  {p.code ? `${p.code} • ` : ""}{p.name}
                                </span>
                                <span className="text-[10px] font-mono text-emerald-400">
                                  {p.progress}%
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 mt-1">
                                Next: {p.nextActionText || "Belum ditentukan — tetapkan Next Action"}
                              </p>
                            </Link>
                          ))
                        )}
                      </div>
                    </section>
                  );
                }

                if (w.id === "ai_suggestions") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-indigo-400" />
                          <h2 className="text-sm font-bold text-white">
                            AI Suggestions (Maks. 3 Prioritas)
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAiPanelOpen(true)}
                          className="text-[11px] text-indigo-400 hover:underline cursor-pointer"
                        >
                          Buka Copilot →
                        </button>
                      </div>
                      {visibleAiSuggestions.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Semua rekomendasi telah ditindaklanjuti.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {visibleAiSuggestions.map((s) => (
                            <div
                              key={s.id}
                              className="rounded-xl border border-indigo-500/20 bg-slate-950/70 p-3 space-y-1.5"
                            >
                              <div className="text-xs font-bold text-slate-100">{s.title}</div>
                              <p className="text-[11px] text-slate-400">
                                <strong className="text-slate-300">Alasan:</strong> {s.reason}
                              </p>
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleSuggestionAction(s.id, "applied")}
                                  className="px-2 py-1 rounded bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold cursor-pointer"
                                >
                                  Tandai Selesai
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSuggestionAction(s.id, "snoozed")}
                                  className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                                >
                                  Tunda 24j
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSuggestionAction(s.id, "dismissed")}
                                  className="px-2 py-1 rounded text-slate-500 hover:text-slate-300 text-[10px] cursor-pointer"
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                }

                if (w.id === "active_projects") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FolderKanban className="w-4 h-4 text-sky-400" />
                          <h2 className="text-sm font-bold text-white">Active Projects</h2>
                        </div>
                        <Link href="/forge/projects" className="text-[11px] text-slate-400 hover:text-white">
                          Semua Proyek ({data.projects.length}) →
                        </Link>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {data.projects
                          .filter((p) => !p.isArchived)
                          .slice(0, 4)
                          .map((p) => (
                            <Link
                              key={p.id}
                              href={`/forge/projects?id=${p.id}`}
                              className="rounded-xl border border-slate-800 bg-slate-950/70 hover:border-slate-700 p-3 space-y-2 transition"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white break-words">
                                  {p.name}
                                </span>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded border ${
                                    PROJECT_STATUS_META[p.status as ForgeProjectStatus]?.badge || ""
                                  }`}
                                >
                                  {PROJECT_STATUS_META[p.status as ForgeProjectStatus]?.label || p.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 break-words">
                                {p.description || p.objectives || "Proyek engineering aktif."}
                              </p>
                              <div className="space-y-1">
                                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                                  <span>Progress</span>
                                  <span>{p.progress}%</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-500 rounded-full transition-all"
                                    style={{ width: `${p.progress}%` }}
                                  />
                                </div>
                              </div>
                            </Link>
                          ))}
                      </div>
                    </section>
                  );
                }

                if (w.id === "pending_ideas") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Lightbulb className="w-4 h-4 text-amber-400" />
                          <h2 className="text-sm font-bold text-white">Pending Ideas</h2>
                        </div>
                        <Link href="/forge/ideas" className="text-[11px] text-slate-400 hover:text-white">
                          Buka Ideas →
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {pendingIdeas.slice(0, 4).map((idea) => (
                          <Link
                            key={idea.id}
                            href={`/forge/ideas?id=${idea.id}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 hover:border-amber-500/30 p-2.5 transition"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white break-words">
                                {idea.title}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {idea.category || "Uncategorized"} • Effort {idea.estimatedEffort || "m"}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded border shrink-0 ${
                                IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.badge || ""
                              }`}
                            >
                              {IDEA_STATUS_META[idea.status as ForgeIdeaStatus]?.label || idea.status}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </section>
                  );
                }

                if (w.id === "open_tasks") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-cyan-400" />
                          <h2 className="text-sm font-bold text-white">Open Tasks</h2>
                        </div>
                        <Link href="/forge/tasks" className="text-[11px] text-slate-400 hover:text-white">
                          Kanban & Timeline →
                        </Link>
                      </div>
                      <div className="space-y-2">
                        {openTasks.slice(0, 5).map((t) => (
                          <div
                            key={t.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs min-w-0"
                          >
                            <span className="break-words text-slate-200">{t.title}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {t.dueDate ? new Date(t.dueDate).toLocaleDateString("id-ID") : t.priority}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                }

                if (w.id === "upcoming_milestones") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Flag className="w-4 h-4 text-rose-400" />
                          <h2 className="text-sm font-bold text-white">Upcoming Milestones</h2>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {upcomingMilestones.length === 0 ? (
                          <p className="text-xs text-slate-500">Semua milestone selesai.</p>
                        ) : (
                          upcomingMilestones.map((m) => {
                            const proj = projectById.get(m.projectId);
                            return (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white break-words">
                                    {m.title}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {proj?.name || "Proyek"}
                                  </div>
                                </div>
                                <span className="text-[10px] font-mono text-slate-300 shrink-0">
                                  {m.dueDate
                                    ? new Date(m.dueDate).toLocaleDateString("id-ID")
                                    : m.status}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  );
                }

                if (w.id === "recent_activity") {
                  return (
                    <section
                      key={w.id}
                      className={`${sizeClass(w.size)} min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-purple-400" />
                          <h2 className="text-sm font-bold text-white">Recent Activity & Audit</h2>
                        </div>
                        <Link href="/forge/settings" className="text-[11px] text-slate-400 hover:text-white">
                          Audit Log →
                        </Link>
                      </div>
                      <div className="space-y-1.5">
                        {data.auditEvents.slice(0, 5).map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2 min-w-0"
                          >
                            <span className="break-words">{ev.summary}</span>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {new Date(ev.createdAt).toLocaleDateString("id-ID")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                }

                return null;
              })}
          </div>
        )}
      </div>
    </ForgeShell>
  );
}
