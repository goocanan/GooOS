"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GooNavbar } from "@/components/GooNavbar";
import { useForge } from "./ForgeProvider";
import { ForgeAiCapability } from "@/lib/forge/types";
import {
  Search,
  Zap,
  Plus,
  Bell,
  Sparkles,
  Sun,
  Moon,
  X,
  Check,
  XCircle,
  ExternalLink,
  ShieldCheck,
  LogIn,
  ChevronRight,
  Cpu,
  ArrowLeft,
} from "lucide-react";

const AI_CAPABILITIES: Array<{ id: ForgeAiCapability; label: string; hint: string }> = [
  { id: "idea_assistant", label: "Idea Assistant", hint: "Matangkan masalah, solusi & risiko" },
  { id: "project_planner", label: "Project Planner", hint: "Susun task & Next Action" },
  { id: "technical_assistant", label: "Technical Assistant", hint: "Rancang eksperimen & validasi" },
  { id: "bom_assistant", label: "BOM Assistant", hint: "Estimasi komponen & proteksi" },
  { id: "content_assistant", label: "Content Assistant", hint: "Buat brief, hook, script & shots" },
  { id: "knowledge_assistant", label: "Knowledge Assistant", hint: "Sintesis catatan & riset teknis" },
  { id: "review_assistant", label: "Review Assistant", hint: "Audit kesiapan & hubungan objek" },
];

export function ForgeShell({
  title,
  subtitle,
  children,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const {
    data,
    loading,
    authenticated,
    isDemo,
    toast,
    showToast,
    refresh,
    activeContext,
    aiPanelOpen,
    setAiPanelOpen,
    quickCaptureOpen,
    setQuickCaptureOpen,
    searchOpen,
    setSearchOpen,
  } = useForge();

  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [isLightSurface, setIsLightSurface] = useState(false);

  // Quick Capture state (<30s, zero required metadata)
  const [quickRaw, setQuickRaw] = useState("");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickCategory, setQuickCategory] = useState("");
  const [quickSubmitting, setQuickSubmitting] = useState(false);

  // Global Search
  const [searchQuery, setSearchQuery] = useState("");

  // AI Copilot Side Panel state
  const [aiCap, setAiCap] = useState<ForgeAiCapability>("idea_assistant");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [editTitleVal, setEditTitleVal] = useState("");
  const [editPayloadJson, setEditPayloadJson] = useState("");

  // Auto-align capability with active context
  useEffect(() => {
    if (activeContext.contextType === "idea") setAiCap("idea_assistant");
    else if (activeContext.contextType === "project") setAiCap("project_planner");
    else if (activeContext.contextType === "bom" || activeContext.contextType === "component")
      setAiCap("bom_assistant");
    else if (activeContext.contextType === "content") setAiCap("content_assistant");
    else if (activeContext.contextType === "knowledge") setAiCap("knowledge_assistant");
    else if (activeContext.contextType === "experiment") setAiCap("technical_assistant");
  }, [activeContext.contextType]);

  // Global shortcuts: Cmd/Ctrl+K (search), Cmd/Ctrl+Shift+C (quick capture)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setQuickCaptureOpen(false);
        setCreateMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setQuickCaptureOpen, setSearchOpen]);

  const unreadNotifs = useMemo(
    () => data.notifications.filter((n) => !n.isRead),
    [data.notifications]
  );

  const pendingProposals = useMemo(
    () => data.aiProposals.filter((p) => p.status === "pending"),
    [data.aiProposals]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      type: string;
      title: string;
      sub: string;
      href: string;
    }> = [];

    for (const i of data.ideas) {
      if (
        i.title.toLowerCase().includes(q) ||
        (i.rawInput || "").toLowerCase().includes(q) ||
        (i.category || "").toLowerCase().includes(q)
      ) {
        results.push({
          id: i.id,
          type: "Idea",
          title: i.title,
          sub: `${i.status} • ${i.category || "Inbox"}`,
          href: `/forge/ideas?id=${i.id}`,
        });
      }
    }
    for (const p of data.projects) {
      if (p.name.toLowerCase().includes(q) || (p.code || "").toLowerCase().includes(q)) {
        results.push({
          id: p.id,
          type: "Project",
          title: `${p.code ? `${p.code} — ` : ""}${p.name}`,
          sub: `${p.status} • ${p.progress}%`,
          href: `/forge/projects?id=${p.id}`,
        });
      }
    }
    for (const t of data.tasks) {
      if (t.title.toLowerCase().includes(q)) {
        results.push({
          id: t.id,
          type: "Task",
          title: t.title,
          sub: `${t.status}${t.isNextAction ? " • Next Action" : ""}`,
          href: `/forge/tasks?id=${t.id}`,
        });
      }
    }
    for (const c of data.components) {
      if (
        c.name.toLowerCase().includes(q) ||
        (c.partNumber || "").toLowerCase().includes(q)
      ) {
        results.push({
          id: c.id,
          type: "Component",
          title: c.name,
          sub: `${c.category} • ${c.partNumber || "Standard"}`,
          href: `/forge/bom?component=${c.id}`,
        });
      }
    }
    for (const d of data.knowledgeDocs) {
      if (
        d.title.toLowerCase().includes(q) ||
        (d.content || "").toLowerCase().includes(q)
      ) {
        results.push({
          id: d.id,
          type: "Knowledge",
          title: d.title,
          sub: `${d.scope} • v${d.version}`,
          href: `/forge/knowledge?id=${d.id}`,
        });
      }
    }
    for (const c of data.contentPieces) {
      if (c.title.toLowerCase().includes(q)) {
        results.push({
          id: c.id,
          type: "Content",
          title: c.title,
          sub: `${c.format} • ${c.status}`,
          href: `/forge/content?id=${c.id}`,
        });
      }
    }
    return results.slice(0, 18);
  }, [data, searchQuery]);

  const handleQuickCaptureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRaw.trim() && !quickTitle.trim()) return;
    setQuickSubmitting(true);
    try {
      const res = await fetch("/api/forge/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: quickTitle.trim() || undefined,
          rawInput: quickRaw.trim() || quickTitle.trim(),
          category: quickCategory.trim() || undefined,
          isQuickCapture: true,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || "Gagal menyimpan quick capture.");
      } else {
        setQuickRaw("");
        setQuickTitle("");
        setQuickCategory("");
        setQuickCaptureOpen(false);
        showToast("Ide tersimpan ke Inbox (<1 detik).");
        await refresh();
      }
    } catch {
      showToast("Terjadi kesalahan saat menyimpan ide.");
    } finally {
      setQuickSubmitting(false);
    }
  };

  const handleGenerateAiDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiGenerating(true);
    try {
      const res = await fetch("/api/forge/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          capability: aiCap,
          contextType: activeContext.contextType,
          contextId: activeContext.contextId,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || "Gagal membuat draft AI.");
      } else {
        setAiPrompt("");
        showToast("Draft AI dibuat. Silakan Preview, Edit & Approve.");
        await refresh();
      }
    } catch {
      showToast("AI Copilot gagal memproses permintaan.");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleProposalDecision = async (
    proposalId: string,
    decision: "approve" | "reject" | "edit"
  ) => {
    try {
      let parsedPayload: any = undefined;
      if (editingProposalId === proposalId && editPayloadJson.trim()) {
        try {
          parsedPayload = JSON.parse(editPayloadJson);
        } catch {
          showToast("Format JSON edit payload tidak valid.");
          return;
        }
      }

      const res = await fetch("/api/forge/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: proposalId,
          decision,
          ...(editingProposalId === proposalId
            ? { title: editTitleVal, payload: parsedPayload }
            : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        showToast(json.error || "Gagal memproses proposal.");
      } else {
        setEditingProposalId(null);
        showToast(
          decision === "approve"
            ? "Perubahan AI disetujui & diterapkan!"
            : decision === "reject"
            ? "Proposal AI ditolak (tidak ada data diubah)."
            : "Draft AI diperbarui."
        );
        await refresh();
      }
    } catch {
      showToast("Gagal memperbarui proposal AI.");
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await fetch("/api/forge/bootstrap", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_notifications_read" }),
      });
      await refresh();
    } catch {}
  };

  return (
    <div
      className={`min-h-screen overflow-x-hidden flex flex-col transition-colors ${
        isLightSurface
          ? "bg-slate-100 text-slate-900"
          : "bg-slate-950 text-slate-100"
      }`}
    >
      <GooNavbar />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 pb-12 pt-3 space-y-5">
        {/* Global Navigation Utilities Header (PRD Section 4.3) */}
        <header
          className={`sticky top-0 md:top-3 z-30 rounded-2xl border px-3 sm:px-3.5 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 backdrop-blur-xl shadow-lg ${
            isLightSurface
              ? "bg-white/90 border-slate-200 text-slate-900"
              : "bg-slate-900/90 border-slate-800/90 text-slate-100"
          }`}
        >
          {/* Left: Back Button + Product Identity + Current Page Title */}
          <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => router.back()}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border text-xs font-semibold shrink-0 transition cursor-pointer ${
                isLightSurface
                  ? "bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200"
                  : "bg-slate-950/80 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
              }`}
              title="Kembali ke halaman sebelumnya"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <Link
              href="/forge"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-bold shrink-0"
            >
              <span>⚒️</span>
              <span>GooForge</span>
            </Link>
            <div className="min-w-0 flex-1">
              {title && (
                <h1 className="text-sm sm:text-base font-bold tracking-tight break-words leading-snug">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="text-[11px] text-slate-400 break-words leading-snug hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Center / Right Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-start md:justify-end">
            {/* Global Search */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition cursor-pointer ${
                isLightSurface
                  ? "bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200"
                  : "bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
              }`}
              title="Global Search (Ctrl/Cmd + K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400 hidden md:inline">
                ⌘K
              </kbd>
            </button>

            {/* Quick Capture (<30s) */}
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition shadow-sm shadow-orange-600/30 cursor-pointer"
              title="Quick Capture Ide (<30 detik, Ctrl+Shift+C)"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Quick Capture</span>
            </button>

            {/* Create New Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
              {createMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setCreateMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-1.5 z-40 space-y-0.5 text-xs">
                    {[
                      { label: "💡 New Idea", href: "/forge/ideas?new=1" },
                      { label: "📐 New Project", href: "/forge/projects?new=1" },
                      { label: "✅ New Task", href: "/forge/tasks?new=1" },
                      { label: "🔩 New Component", href: "/forge/bom?new=1" },
                      { label: "🧪 New Experiment", href: "/forge/experiments?new=1" },
                      { label: "📚 New Knowledge Doc", href: "/forge/knowledge?new=1" },
                      { label: "🎬 New Content Piece", href: "/forge/content?new=1" },
                    ].map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setCreateMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 transition"
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setCreateMenuOpen(false);
                }}
                className="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
                title="Notification Center"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-3 z-40 space-y-2">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                      <span className="text-xs font-bold text-white">Notifikasi GooForge</span>
                      {unreadNotifs.length > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] text-orange-400 hover:underline cursor-pointer"
                        >
                          Tandai semua dibaca
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-1.5">
                      {data.notifications.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">Belum ada notifikasi.</p>
                      ) : (
                        data.notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded-xl border text-xs ${
                              n.isRead
                                ? "bg-slate-950/50 border-slate-800/60 text-slate-400"
                                : "bg-orange-500/10 border-orange-500/30 text-slate-200"
                            }`}
                          >
                            <div className="font-semibold">{n.title}</div>
                            <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme Switch (Modern Dark / Light Surface preview) */}
            <button
              type="button"
              onClick={() => setIsLightSurface((v) => !v)}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
              title={isLightSurface ? "Switch to Modern Dark" : "Switch to Light Surface"}
            >
              {isLightSurface ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* AI Copilot Launcher */}
            <button
              type="button"
              onClick={() => setAiPanelOpen(!aiPanelOpen)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                aiPanelOpen
                  ? "bg-indigo-600 border-indigo-500 text-white"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-indigo-300"
              }`}
              title="Buka Contextual AI Copilot"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Copilot</span>
              {pendingProposals.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                  {pendingProposals.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Anonymous / Demo Banner */}
        {!authenticated && !loading && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-amber-300">
                Masuk ke GooOS Identity untuk Workspace GooForge Anda
              </div>
              <p className="text-xs text-slate-300">
                GooForge menyimpan ide, proyek, BOM, knowledge, dan approval AI secara terisolasi per akun & workspace.
              </p>
            </div>
            <Link
              href="/auth/login"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk Sekarang</span>
            </Link>
          </div>
        )}

        {isDemo && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-200 flex items-center justify-between">
            <span>
              <strong>Mode Demo GooForge (Read-Only):</strong> Anda melihat contoh proyek Bench PSU & ESP32 Audio Player. Masuk sebagai pemilik untuk membuat atau mengubah data.
            </span>
          </div>
        )}

        {/* Main Workspace Content + Optional Contextual AI Side Panel */}
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          <div className="flex-1 min-w-0 w-full">{children}</div>

          {aiPanelOpen && (
            <aside className="w-full lg:w-[390px] shrink-0 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 space-y-4 shadow-2xl lg:sticky lg:top-20">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span className="text-sm font-bold text-white">GooForge AI Copilot</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Konteks aktif:{" "}
                    <span className="text-orange-300 font-semibold">
                      {activeContext.label || activeContext.contextType}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiPanelOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Capability Selector */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Specialized Capability
                </label>
                <select
                  value={aiCap}
                  onChange={(e) => setAiCap(e.target.value as ForgeAiCapability)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
                >
                  {AI_CAPABILITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {c.hint}
                    </option>
                  ))}
                </select>
              </div>

              {/* Prompt Form */}
              <form onSubmit={handleGenerateAiDraft} className="space-y-2">
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Minta AI membuat draft task, komponen BOM, rencana uji, brief konten, atau analisis teknis..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    AI Assists, User Approves (100%)
                  </span>
                  <button
                    type="submit"
                    disabled={aiGenerating || !aiPrompt.trim()}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {aiGenerating ? "Menyusun Draft..." : "Generate Draft"}
                  </button>
                </div>
              </form>

              {/* Pending Proposals Queue */}
              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Menunggu Persetujuan ({pendingProposals.length})
                  </span>
                  <Link href="/forge/ai" className="text-[11px] text-indigo-400 hover:underline">
                    Buka AI Center →
                  </Link>
                </div>

                {pendingProposals.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 text-center rounded-xl border border-dashed border-slate-800">
                    Belum ada draft tertunda. Semua perubahan AI wajib Anda setujui dulu.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {pendingProposals.map((prop) => {
                      const isEditing = editingProposalId === prop.id;
                      return (
                        <div
                          key={prop.id}
                          className="rounded-xl border border-indigo-500/30 bg-slate-950/80 p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-bold text-white">{prop.title}</div>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 shrink-0">
                              {prop.proposedAction}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-relaxed">
                            {prop.rationale}
                          </p>

                          {Array.isArray(prop.assumptions) && prop.assumptions.length > 0 && (
                            <div className="text-[10px] text-slate-400 bg-slate-900/70 rounded-lg p-2">
                              <strong className="text-slate-300">Asumsi:</strong>{" "}
                              {prop.assumptions.join(" • ")}
                            </div>
                          )}

                          {Array.isArray(prop.sources) && prop.sources.length > 0 && (
                            <div className="space-y-1">
                              {prop.sources.map((s: any, idx: number) => (
                                <div
                                  key={idx}
                                  className="text-[10px] text-slate-400 flex items-center gap-1.5"
                                >
                                  <span className="px-1 py-0.2 rounded bg-slate-800 text-slate-300 uppercase">
                                    {s.kind || "ref"}
                                  </span>
                                  <span className="truncate">{s.title}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {isEditing ? (
                            <div className="space-y-2 pt-1">
                              <input
                                type="text"
                                value={editTitleVal}
                                onChange={(e) => setEditTitleVal(e.target.value)}
                                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
                              />
                              <textarea
                                rows={5}
                                value={editPayloadJson}
                                onChange={(e) => setEditPayloadJson(e.target.value)}
                                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] font-mono text-emerald-300"
                              />
                            </div>
                          ) : (
                            <pre className="text-[10px] font-mono text-slate-400 bg-slate-900/90 rounded-lg p-2 overflow-x-auto max-h-28">
                              {JSON.stringify(prop.payload, null, 2)}
                            </pre>
                          )}

                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleProposalDecision(prop.id, "approve")}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve & Apply</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  handleProposalDecision(prop.id, "edit");
                                } else {
                                  setEditingProposalId(prop.id);
                                  setEditTitleVal(prop.title);
                                  setEditPayloadJson(JSON.stringify(prop.payload, null, 2));
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              {isEditing ? "Save Edit" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleProposalDecision(prop.id, "reject")}
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                              title="Reject Proposal"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </main>

      {/* Quick Capture Modal (<30s capture) */}
      {quickCaptureOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-orange-400" />
                <h2 className="text-sm font-bold text-white">
                  Quick Capture — Capture First, Organize Later
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuickCaptureOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickCaptureSubmit} className="space-y-3">
              <textarea
                autoFocus
                rows={4}
                value={quickRaw}
                onChange={(e) => setQuickRaw(e.target.value)}
                placeholder="Tulis ide mentah apa saja secara cepat... (tanpa wajib mengisi kategori, prioritas, atau status)"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-sm text-white placeholder:text-slate-500 focus:border-orange-500 outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Judul singkat (opsional)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                <input
                  type="text"
                  value={quickCategory}
                  onChange={(e) => setQuickCategory(e.target.value)}
                  placeholder="Kategori (opsional, misal: ESP32 / 3D Print)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-500">
                  Masuk langsung ke Ideas Inbox • Target simpan &lt; 1 detik
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickCaptureOpen(false)}
                    className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={quickSubmitting || (!quickRaw.trim() && !quickTitle.trim())}
                    className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {quickSubmitting ? "Menyimpan..." : "Simpan ke Inbox"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Search Modal (Cmd+K) */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-16 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari ide, proyek, task, komponen BOM, eksperimen, knowledge, atau konten..."
                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-2 space-y-1">
              {!searchQuery.trim() ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                  <Cpu className="w-5 h-5 mx-auto text-slate-600" />
                  <p>Ketik kata kunci untuk mencari di seluruh objek GooForge.</p>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ada objek cocok dengan &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={`${res.type}-${res.id}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(res.href);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800 text-left transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{res.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{res.sub}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-orange-300 border border-slate-700">
                        {res.type}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 border border-orange-500/40 text-xs font-semibold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
