"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { Plus, FlaskConical, Sparkles, Trash2, X } from "lucide-react";

const EXP_STATUS_BADGES: Record<string, string> = {
  planned: "bg-slate-800 text-slate-300 border-slate-700",
  running: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  passed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  failed: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  inconclusive: "bg-purple-500/15 text-purple-300 border-purple-500/30",
};

export default function ForgeExperimentsPage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [setupNotes, setSetupNotes] = useState("");
  const [expectedOutcome, setExpectedOutcome] = useState("");

  useEffect(() => {
    if (searchParams.get("new") === "1") setCreateOpen(true);
    setActiveContext({
      contextType: "experiment",
      contextId: null,
      label: "Engineering Experiments",
    });
  }, [searchParams, setActiveContext]);

  const projectMap = new Map(data.projects.map((p) => [p.id, p]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/forge/experiments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        projectId: projectId || null,
        hypothesis: hypothesis.trim() || null,
        setupNotes: setupNotes.trim() || null,
        expectedOutcome: expectedOutcome.trim() || null,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setTitle("");
      setHypothesis("");
      setSetupNotes("");
      setExpectedOutcome("");
      setCreateOpen(false);
      showToast("Eksperimen dibuat.");
      await refresh();
    }
  };

  const handleUpdate = async (id: string, patch: Record<string, any>) => {
    const res = await fetch("/api/forge/experiments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    const json = await res.json();
    if (json.success) {
      showToast("Hasil eksperimen diperbarui.");
      await refresh();
    }
  };

  return (
    <ForgeShell
      title="Experiments & Validation Lab"
      subtitle="Catat hipotesis, parameter pengujian, hasil aktual, dan validasi risiko engineering."
    >
      <div className="space-y-4">
        <div className="flex justify-between items-center gap-3">
          <div className="text-xs text-slate-400">
            Total Eksperimen: <strong className="text-white">{data.experiments.length}</strong>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAiPanelOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Test Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Eksperimen Baru</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.experiments.map((exp) => {
            const proj = exp.projectId ? projectMap.get(exp.projectId) : null;
            return (
              <div
                key={exp.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 text-rose-400" />
                      <h3 className="text-sm font-bold text-white">{exp.title}</h3>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {proj ? `${proj.code} — ${proj.name}` : "Eksperimen Mandiri"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={exp.status}
                      onChange={(e) => handleUpdate(exp.id, { status: e.target.value })}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        EXP_STATUS_BADGES[exp.status] || "bg-slate-800 text-white"
                      }`}
                    >
                      <option value="planned">Planned</option>
                      <option value="running">Running</option>
                      <option value="passed">Passed</option>
                      <option value="failed">Failed</option>
                      <option value="inconclusive">Inconclusive</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/forge/experiments?id=${exp.id}`, { method: "DELETE" });
                        showToast("Eksperimen dihapus.");
                        await refresh();
                      }}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  {exp.hypothesis && (
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Hypothesis</span>
                      <p className="text-slate-200 mt-0.5">{exp.hypothesis}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Expected</span>
                      <p className="text-slate-300 mt-0.5">{exp.expectedOutcome || "—"}</p>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5">
                      <span className="text-[10px] font-bold uppercase text-emerald-400">Actual Outcome</span>
                      <textarea
                        rows={2}
                        defaultValue={exp.actualOutcome || ""}
                        onBlur={(e) => handleUpdate(exp.id, { actualOutcome: e.target.value })}
                        placeholder="Catat hasil observasi..."
                        className="w-full mt-1 bg-transparent text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Rencana Eksperimen Baru</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul uji eksperimen"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="">Terkait Proyek (opsional)</option>
                {data.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
              <textarea
                rows={2}
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
                placeholder="Hipotesis pengujian..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={expectedOutcome}
                onChange={(e) => setExpectedOutcome(e.target.value)}
                placeholder="Expected outcome / target terukur"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={setupNotes}
                onChange={(e) => setSetupNotes(e.target.value)}
                placeholder="Setup alat ukur / catatan kondisi"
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
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
