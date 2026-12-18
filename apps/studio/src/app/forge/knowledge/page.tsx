"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { Plus, Search, BookOpen, History, Sparkles, X, Trash2 } from "lucide-react";

export default function ForgeKnowledgePage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Edit active doc
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editStatus, setEditStatus] = useState("draft");
  const [changeReason, setChangeReason] = useState("");

  // New Doc Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newScope, setNewScope] = useState("project");
  const [newType, setNewType] = useState("markdown");
  const [newProjId, setNewProjId] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newContent, setNewContent] = useState("");

  useEffect(() => {
    const idParam = searchParams.get("id");
    if (searchParams.get("new") === "1") setCreateOpen(true);
    if (idParam) setSelectedId(idParam);
    else if (!selectedId && data.knowledgeDocs.length > 0)
      setSelectedId(data.knowledgeDocs[0].id);
  }, [searchParams, data.knowledgeDocs, selectedId]);

  const selectedDoc = useMemo(
    () => data.knowledgeDocs.find((d) => d.id === selectedId) || null,
    [data.knowledgeDocs, selectedId]
  );

  useEffect(() => {
    if (selectedDoc) {
      setEditTitle(selectedDoc.title);
      setEditContent(selectedDoc.content);
      setEditStatus(selectedDoc.status);
      setChangeReason("");
      setActiveContext({
        contextType: "knowledge",
        contextId: selectedDoc.id,
        label: `Knowledge: ${selectedDoc.title}`,
      });
    }
  }, [selectedDoc, setActiveContext]);

  const projectMap = new Map(data.projects.map((p) => [p.id, p]));

  const filteredDocs = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.knowledgeDocs.filter((d) => {
      if (scopeFilter !== "all" && d.scope !== scopeFilter) return false;
      if (typeFilter !== "all" && d.docType !== typeFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.summary || "").toLowerCase().includes(q) ||
        (d.content || "").toLowerCase().includes(q) ||
        (Array.isArray(d.tags) && d.tags.some((t: string) => t.toLowerCase().includes(q)))
      );
    });
  }, [data.knowledgeDocs, search, scopeFilter, typeFilter]);

  const docVersions = useMemo(
    () => data.knowledgeVersions.filter((v) => v.documentId === selectedId),
    [data.knowledgeVersions, selectedId]
  );

  const handleSaveDoc = async () => {
    if (!selectedDoc) return;
    const res = await fetch(`/api/forge/knowledge/${selectedDoc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editTitle,
        content: editContent,
        status: editStatus,
        changeReason: changeReason.trim() || "Pembaruan catatan teknis",
      }),
    });
    const json = await res.json();
    if (json.success) {
      setChangeReason("");
      showToast(`Dokumen disimpan (v${json.data.version}).`);
      await refresh();
    }
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await fetch("/api/forge/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle.trim(),
        scope: newScope,
        docType: newType,
        projectId: newProjId || null,
        summary: newSummary.trim() || null,
        content: newContent,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewTitle("");
      setNewSummary("");
      setNewContent("");
      setCreateOpen(false);
      setSelectedId(json.data.id);
      showToast("Dokumen Knowledge dibuat.");
      await refresh();
    }
  };

  return (
    <ForgeShell
      title="Knowledge Library"
      subtitle="Dokumentasi teknis, pinout, wiring, datasheet, referensi CAD/STL, dan riwayat revisi terstruktur."
    >
      <div className="space-y-4">
        {/* Search & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari keyword, tag, atau isi dokumen..."
                className="pl-8 pr-3 py-1.5 w-64 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              />
            </div>
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Scope</option>
              <option value="project">Project-specific</option>
              <option value="reusable">Reusable Knowledge</option>
              <option value="reference">Reference</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Tipe</option>
              <option value="markdown">Markdown</option>
              <option value="wiring">Wiring Diagram</option>
              <option value="cad_ref">CAD Ref</option>
              <option value="stl_ref">STL Ref</option>
              <option value="datasheet">Datasheet</option>
              <option value="research">Research</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAiPanelOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Research</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Dokumen Baru</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Document List */}
          <div className="lg:col-span-4 space-y-2">
            {filteredDocs.map((d) => {
              const originProj = d.projectId ? projectMap.get(d.projectId) : null;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 space-y-1.5 cursor-pointer transition ${
                    d.id === selectedId
                      ? "bg-slate-900 border-purple-500/50"
                      : "bg-slate-900/50 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300">
                      {d.docType} • v{d.version}
                    </span>
                    <span className="text-[10px] text-slate-400">{d.scope}</span>
                  </div>
                  <div className="text-xs font-bold text-white">{d.title}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-2">
                    {d.summary || d.content}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Asal: {originProj ? `${originProj.code} ${originProj.name}` : "Reusable Knowledge"}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Document Editor + Versioning */}
          <div className="lg:col-span-8">
            {!selectedDoc ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-xs text-slate-500">
                Pilih dokumen knowledge untuk membaca, mengedit, atau melihat riwayat versi.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-purple-400" />
                    <span className="text-xs font-mono text-slate-400">
                      Versi {selectedDoc.version} • {selectedDoc.scope}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHistory((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-200 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Riwayat ({docVersions.length})</span>
                    </button>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="draft">Draft</option>
                      <option value="verified">Verified</option>
                      <option value="deprecated">Deprecated</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/forge/knowledge/${selectedDoc.id}`, {
                          method: "DELETE",
                        });
                        setSelectedId(null);
                        showToast("Dokumen dihapus.");
                        await refresh();
                      }}
                      className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {showHistory && (
                  <div className="rounded-xl border border-purple-500/30 bg-slate-950/80 p-3 space-y-2">
                    <div className="text-xs font-bold text-purple-300">Revision History</div>
                    {docVersions.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between text-[11px] border-b border-slate-800/70 pb-1.5"
                      >
                        <div>
                          <strong className="text-white font-mono">v{v.version}</strong> —{" "}
                          <span className="text-slate-300">{v.changeReason || "Updated"}</span>
                        </div>
                        <span className="text-slate-500 font-mono">
                          {new Date(v.createdAt).toLocaleString("id-ID")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-bold text-white"
                />
                <textarea
                  rows={12}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs font-mono text-slate-200 leading-relaxed"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    placeholder="Alasan perubahan untuk log versi (changeReason)..."
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveDoc}
                    className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Revisi Baru
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Dokumen Knowledge Baru</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDoc} className="space-y-3">
              <input
                required
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Judul dokumen teknis"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-white"
                >
                  <option value="project">Project-specific</option>
                  <option value="reusable">Reusable</option>
                  <option value="reference">Reference</option>
                </select>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-white"
                >
                  <option value="markdown">Markdown</option>
                  <option value="wiring">Wiring</option>
                  <option value="cad_ref">CAD Ref</option>
                  <option value="stl_ref">STL Ref</option>
                  <option value="datasheet">Datasheet</option>
                  <option value="research">Research</option>
                </select>
                <select
                  value={newProjId}
                  onChange={(e) => setNewProjId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-slate-300"
                >
                  <option value="">Reusable / Global</option>
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.code}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Ringkasan singkat"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={5}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Isi dokumentasi Markdown / catatan wiring / spesifikasi..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">
                  Simpan Dokumen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
