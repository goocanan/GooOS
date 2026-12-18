"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import {
  CONTENT_FORMATS,
  CONTENT_WORKFLOW_STEPS,
  ForgeContentWorkflowStatus,
} from "@/lib/forge/types";
import {
  Film,
  Plus,
  Sparkles,
  TrendingUp,
  ExternalLink,
  Trash2,
  X,
  Clapperboard,
} from "lucide-react";

export default function ForgeContentPage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [editorTab, setEditorTab] = useState<"brief" | "shots" | "variants" | "metrics">("brief");

  // Edit active content
  const [form, setForm] = useState<any>(null);
  const [newShotScene, setNewShotScene] = useState("");
  const [newShotVisual, setNewShotVisual] = useState("");
  const [newSbTitle, setNewSbTitle] = useState("");
  const [newSbNotes, setNewSbNotes] = useState("");
  const [newVarPlatform, setNewVarPlatform] = useState("YouTube Shorts");
  const [newVarTitle, setNewVarTitle] = useState("");

  // New Content Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newProjId, setNewProjId] = useState("");
  const [newFormat, setNewFormat] = useState(CONTENT_FORMATS[0]);
  const [newPlatform, setNewPlatform] = useState("youtube");

  // New Snapshot Form (append-only)
  const [snapViews, setSnapViews] = useState("0");
  const [snapLikes, setSnapLikes] = useState("0");
  const [snapComments, setSnapComments] = useState("0");
  const [snapShares, setSnapShares] = useState("0");
  const [snapSaves, setSnapSaves] = useState("0");
  const [snapNotes, setSnapNotes] = useState("");

  useEffect(() => {
    const idParam = searchParams.get("id");
    if (searchParams.get("new") === "1") setCreateOpen(true);
    if (idParam) setSelectedId(idParam);
    else if (!selectedId && data.contentPieces.length > 0)
      setSelectedId(data.contentPieces[0].id);
  }, [searchParams, data.contentPieces, selectedId]);

  const selectedPiece = useMemo(
    () => data.contentPieces.find((c) => c.id === selectedId) || null,
    [data.contentPieces, selectedId]
  );

  useEffect(() => {
    if (selectedPiece) {
      setForm({
        ...selectedPiece,
        shotList: Array.isArray(selectedPiece.shotList) ? selectedPiece.shotList : [],
        storyboard: Array.isArray(selectedPiece.storyboard) ? selectedPiece.storyboard : [],
        platformVariants: Array.isArray(selectedPiece.platformVariants)
          ? selectedPiece.platformVariants
          : [],
      });
      setActiveContext({
        contextType: "content",
        contextId: selectedPiece.id,
        label: `Content: ${selectedPiece.title}`,
      });
    } else {
      setForm(null);
    }
  }, [selectedPiece, setActiveContext]);

  const projectMap = new Map(data.projects.map((p) => [p.id, p]));

  const pieceSnapshots = useMemo(
    () =>
      data.contentSnapshots.filter((s) => s.contentId === selectedId),
    [data.contentSnapshots, selectedId]
  );

  const filteredPieces = useMemo(
    () =>
      data.contentPieces.filter(
        (c) => statusFilter === "all" || c.status === statusFilter
      ),
    [data.contentPieces, statusFilter]
  );

  const handleSavePiece = async () => {
    if (!form) return;
    const res = await fetch(`/api/forge/content/${form.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: form.projectId || null,
        title: form.title,
        objective: form.objective,
        targetAudience: form.targetAudience,
        angle: form.angle,
        hook: form.hook,
        script: form.script,
        shotList: form.shotList,
        storyboard: form.storyboard,
        platform: form.platform,
        format: form.format,
        platformVariants: form.platformVariants,
        status: form.status,
        publishNotes: form.publishNotes,
      }),
    });
    const json = await res.json();
    if (json.success) {
      showToast("Content piece disimpan.");
      await refresh();
    }
  };

  const handleCreatePiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch("/api/forge/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        projectId: newProjId || null,
        format: newFormat,
        platform: newPlatform,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewTitle("");
      setCreateOpen(false);
      setSelectedId(json.data.id);
      showToast("Content piece dibuat.");
      await refresh();
    }
  };

  const handleAddSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPiece) return;
    const res = await fetch(`/api/forge/content/${selectedPiece.id}/snapshots`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: selectedPiece.platform,
        views: Number(snapViews) || 0,
        likes: Number(snapLikes) || 0,
        comments: Number(snapComments) || 0,
        shares: Number(snapShares) || 0,
        saves: Number(snapSaves) || 0,
        notes: snapNotes.trim() || null,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setSnapNotes("");
      showToast("Snapshot performa ditambahkan (riwayat lama tetap terjaga).");
      await refresh();
    }
  };

  return (
    <ForgeShell
      title="Content Production Hub"
      subtitle="Strategi, Brief, Hook, Script, Shot List, Storyboard & Snapshot Metrik — terhubung langsung ke Proyek Engineering."
    >
      <div className="space-y-4">
        {/* Top Bar + GooStudio Boundary Note */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Tahap Workflow</option>
              {CONTENT_WORKFLOW_STEPS.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
            <Link
              href="/content"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka GooStudio Media Planner</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAiPanelOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Hook & Script</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Konten Baru</span>
            </button>
          </div>
        </div>

        {/* Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Content List */}
          <div className="lg:col-span-4 space-y-2">
            {filteredPieces.map((c) => {
              const proj = c.projectId ? projectMap.get(c.projectId) : null;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 space-y-1.5 cursor-pointer transition ${
                    c.id === selectedId
                      ? "bg-slate-900 border-orange-500/50"
                      : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/15 text-orange-300">
                      {c.format}
                    </span>
                    <span className="text-[10px] uppercase text-slate-400">{c.status}</span>
                  </div>
                  <div className="text-xs font-bold text-white">{c.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {proj ? `${proj.code} • ${proj.name}` : "Konten Mandiri"}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Editor */}
          <div className="lg:col-span-8">
            {!form ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-xs text-slate-500">
                Pilih content piece di kiri untuk mengedit brief, script, shot list, atau metrik.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-orange-400" />
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value as ForgeContentWorkflowStatus })
                      }
                      className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-white font-semibold"
                    >
                      {CONTENT_WORKFLOW_STEPS.map((st) => (
                        <option key={st.id} value={st.id}>
                          Workflow: {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    {(["brief", "shots", "variants", "metrics"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setEditorTab(t)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          editorTab === t ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {t === "brief"
                          ? "Brief & Script"
                          : t === "shots"
                          ? "Shot List & Board"
                          : t === "variants"
                          ? "Platform Variants"
                          : "Snapshots"}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/forge/content/${form.id}`, { method: "DELETE" });
                        setSelectedId(null);
                        showToast("Content piece dihapus.");
                        await refresh();
                      }}
                      className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {editorTab === "brief" && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-bold text-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={form.projectId || ""}
                        onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                        className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="">Tanpa Proyek</option>
                        {data.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={form.format}
                        onChange={(e) => setForm({ ...form, format: e.target.value })}
                        className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                      >
                        {CONTENT_FORMATS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={form.targetAudience || ""}
                        onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                        placeholder="Target audience..."
                        className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Objective & Content Angle</label>
                      <input
                        type="text"
                        value={form.angle || ""}
                        onChange={(e) => setForm({ ...form, angle: e.target.value })}
                        placeholder="Angle utama..."
                        className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-orange-300 font-bold">Hook</label>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              hook: `Stop beli alat mahal! Ini cara kerja ${form.title} dengan komponen rakitan sendiri.`,
                            })
                          }
                          className="text-[10px] text-indigo-400 hover:underline cursor-pointer"
                        >
                          ⚡ Quick Hook Idea
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={form.hook || ""}
                        onChange={(e) => setForm({ ...form, hook: e.target.value })}
                        className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Script Editor</label>
                      <textarea
                        rows={7}
                        value={form.script || ""}
                        onChange={(e) => setForm({ ...form, script: e.target.value })}
                        className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs font-mono text-slate-200"
                      />
                    </div>
                  </div>
                )}

                {editorTab === "shots" && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Clapperboard className="w-4 h-4 text-orange-400" />
                        <span>Shot List ({form.shotList.length})</span>
                      </div>
                      {form.shotList.map((s: any, idx: number) => (
                        <div key={s.id || idx} className="flex items-center justify-between gap-2 text-xs bg-slate-900 rounded-lg px-3 py-2">
                          <div>
                            <strong className="text-white">{s.scene}</strong>
                            <div className="text-[11px] text-slate-400">{s.visual}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                shotList: form.shotList.filter((_: any, i: number) => i !== idx),
                              })
                            }
                            className="text-slate-500 hover:text-rose-400"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={newShotScene}
                          onChange={(e) => setNewShotScene(e.target.value)}
                          placeholder="Scene (contoh: B-Roll Solder)"
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={newShotVisual}
                          onChange={(e) => setNewShotVisual(e.target.value)}
                          placeholder="Visual / Kamera..."
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newShotScene.trim()) return;
                            setForm({
                              ...form,
                              shotList: [
                                ...form.shotList,
                                {
                                  id: `shot_${Date.now()}`,
                                  scene: newShotScene.trim(),
                                  visual: newShotVisual.trim(),
                                },
                              ],
                            });
                            setNewShotScene("");
                            setNewShotVisual("");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
                        >
                          + Shot
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                      <div className="text-xs font-bold text-white">Storyboard Frames ({form.storyboard.length})</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {form.storyboard.map((sb: any, idx: number) => (
                          <div key={sb.id || idx} className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-xs">
                            <div className="font-bold text-orange-300">Frame {idx + 1}: {sb.title}</div>
                            <p className="text-[11px] text-slate-400 mt-0.5">{sb.notes}</p>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={newSbTitle}
                          onChange={(e) => setNewSbTitle(e.target.value)}
                          placeholder="Judul frame"
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={newSbNotes}
                          onChange={(e) => setNewSbNotes(e.target.value)}
                          placeholder="Catatan visual/overlay"
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newSbTitle.trim()) return;
                            setForm({
                              ...form,
                              storyboard: [
                                ...form.storyboard,
                                {
                                  id: `sb_${Date.now()}`,
                                  frame: form.storyboard.length + 1,
                                  title: newSbTitle.trim(),
                                  notes: newSbNotes.trim(),
                                },
                              ],
                            });
                            setNewSbTitle("");
                            setNewSbNotes("");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
                        >
                          + Frame
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {editorTab === "variants" && (
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-white">Platform Variants</div>
                    {form.platformVariants.map((v: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
                        <div>
                          <strong className="text-orange-300">{v.platform}</strong> — {v.title}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              platformVariants: form.platformVariants.filter((_: any, i: number) => i !== idx),
                            })
                          }
                          className="text-slate-500 hover:text-rose-400"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={newVarPlatform}
                        onChange={(e) => setNewVarPlatform(e.target.value)}
                        className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                      >
                        {CONTENT_FORMATS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={newVarTitle}
                        onChange={(e) => setNewVarTitle(e.target.value)}
                        placeholder="Judul adaptasi platform..."
                        className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newVarTitle.trim()) return;
                          setForm({
                            ...form,
                            platformVariants: [
                              ...form.platformVariants,
                              {
                                platform: newVarPlatform,
                                format: newVarPlatform,
                                title: newVarTitle.trim(),
                                status: "idea",
                              },
                            ],
                          });
                          setNewVarTitle("");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
                      >
                        + Variant
                      </button>
                    </div>
                  </div>
                )}

                {editorTab === "metrics" && (
                  <div className="space-y-4">
                    <form onSubmit={handleAddSnapshot} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-3">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                        <span>Catat Snapshot Performa Baru (Append-Only Time Series)</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-400">Views</label>
                          <input type="number" value={snapViews} onChange={(e) => setSnapViews(e.target.value)} className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Likes</label>
                          <input type="number" value={snapLikes} onChange={(e) => setSnapLikes(e.target.value)} className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Comments</label>
                          <input type="number" value={snapComments} onChange={(e) => setSnapComments(e.target.value)} className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Shares</label>
                          <input type="number" value={snapShares} onChange={(e) => setSnapShares(e.target.value)} className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400">Saves</label>
                          <input type="number" value={snapSaves} onChange={(e) => setSnapSaves(e.target.value)} className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1 text-xs text-white" />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={snapNotes}
                          onChange={(e) => setSnapNotes(e.target.value)}
                          placeholder="Catatan snapshot (misal: H+7 setelah publish)"
                          className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                          Rekam Snapshot
                        </button>
                      </div>
                    </form>

                    <div className="space-y-1.5">
                      {pieceSnapshots.map((s) => (
                        <div key={s.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                          <div>
                            <span className="font-mono text-white font-bold">
                              {s.views} views • {s.likes} likes • {s.comments} cmts • ER {s.engagementRate}%
                            </span>
                            {s.notes && <div className="text-[10px] text-slate-400">{s.notes}</div>}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(s.snapshotDate).toLocaleString("id-ID")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {editorTab !== "metrics" && (
                  <div className="flex justify-end pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={handleSavePiece}
                      className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Simpan Content Piece
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Content Piece Baru</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePiece} className="space-y-3">
              <input
                required
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Judul konten"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <select
                value={newProjId}
                onChange={(e) => setNewProjId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="">Terkait Proyek (opsional)</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newFormat}
                  onChange={(e) => setNewFormat(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  {CONTENT_FORMATS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value)}
                  placeholder="Platform (youtube/instagram/tiktok)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300">Batal</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">Buat</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
