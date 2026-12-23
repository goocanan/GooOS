"use client";

import React, { useEffect, useState } from "react";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { ForgeAiCapability } from "@/lib/forge/types";
import {
  Sparkles,
  Check,
  XCircle,
  ShieldCheck,
  Edit3,
  Clock,
} from "lucide-react";

const CAPABILITIES: Array<{ id: ForgeAiCapability; label: string }> = [
  { id: "idea_assistant", label: "Idea Assistant" },
  { id: "project_planner", label: "Project Planner" },
  { id: "technical_assistant", label: "Technical Assistant" },
  { id: "bom_assistant", label: "BOM Assistant" },
  { id: "content_assistant", label: "Content Assistant" },
  { id: "knowledge_assistant", label: "Knowledge Assistant" },
  { id: "review_assistant", label: "Review Assistant" },
];

export default function ForgeAiPage() {
  const { data, refresh, showToast, setActiveContext } = useForge();

  const [capability, setCapability] = useState<ForgeAiCapability>("project_planner");
  const [contextType, setContextType] = useState("project");
  const [contextId, setContextId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPayload, setEditPayload] = useState("");

  useEffect(() => {
    setActiveContext({
      contextType: "global",
      contextId: null,
      label: "AI Assistant & Approval Queue",
    });
  }, [setActiveContext]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/forge/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capability,
          contextType,
          contextId: contextId || null,
          prompt: prompt.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setPrompt("");
        showToast("Draft proposal AI dibuat — tinjau & setujui sebelum diterapkan.");
        await refresh();
      } else {
        showToast(json.error || "Gagal memanggil AI Gateway.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (
    proposalId: string,
    decision: "approve" | "reject" | "edit"
  ) => {
    let parsedPayload: any = undefined;
    if (editingId === proposalId && editPayload.trim()) {
      try {
        parsedPayload = JSON.parse(editPayload);
      } catch {
        showToast("JSON payload tidak valid.");
        return;
      }
    }

    const res = await fetch("/api/forge/ai", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: proposalId,
        decision,
        ...(editingId === proposalId ? { title: editTitle, payload: parsedPayload } : {}),
      }),
    });
    const json = await res.json();
    if (json.success) {
      setEditingId(null);
      showToast(
        decision === "approve"
          ? "Proposal disetujui & diterapkan!"
          : decision === "reject"
          ? "Proposal ditolak."
          : "Edit draft disimpan."
      );
      await refresh();
    }
  };

  const pending = data.aiProposals.filter((p) => p.status === "pending");
  const history = data.aiProposals.filter((p) => p.status !== "pending");

  return (
    <ForgeShell
      title="AI Assistant — Approval & Research Center"
      subtitle="AI Assists, User Approves (100%). Semua draft, analisis sumber, & perubahan selalu melalui Preview → Edit → Approve / Reject."
    >
      <div className="space-y-5">
        {/* AI Request Workbench */}
        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Kirim Tugas ke GooForge Intelligence Layer</h2>
            </div>
            <span className="text-[11px] text-emerald-300 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Model: {data.preferences.aiPreferredModel}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={capability}
              onChange={(e) => setCapability(e.target.value as ForgeAiCapability)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
            >
              {CAPABILITIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <select
              value={contextType}
              onChange={(e) => {
                setContextType(e.target.value);
                setContextId("");
              }}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
            >
              <option value="project">Konteks: Project</option>
              <option value="idea">Konteks: Idea</option>
              <option value="bom">Konteks: BOM</option>
              <option value="content">Konteks: Content</option>
              <option value="global">Konteks: Global Workspace</option>
            </select>
            <select
              value={contextId}
              onChange={(e) => setContextId(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
            >
              <option value="">Pilih objek spesifik (opsional)</option>
              {contextType === "idea" &&
                data.ideas.map((i) => (
                  <option key={i.id} value={i.id}>{i.title}</option>
                ))}
              {(contextType === "project" || contextType === "bom") &&
                data.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              {contextType === "content" &&
                data.contentPieces.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
            </select>
          </div>

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Contoh: Analisa kebutuhan sekring & heatsink untuk Bench Power Supply lalu usulkan item BOM yang aman..."
            className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-white"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !prompt.trim()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {busy ? "Menghasilkan Proposal..." : "Generate AI Proposal"}
            </button>
          </div>
        </form>

        {/* Pending Approvals */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-white">
            Menunggu Persetujuan Anda ({pending.length})
          </h3>
          {pending.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
              Tidak ada proposal AI yang tertunda.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {pending.map((p) => {
                const isEdit = editingId === p.id;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-indigo-500/30 bg-slate-900/80 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                          {p.capability} → {p.proposedAction}
                        </span>
                        <h4 className="text-sm font-bold text-white mt-1.5">{p.title}</h4>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300">{p.rationale}</p>

                    {/* Transparency: Assumptions & Sources */}
                    {Array.isArray(p.assumptions) && p.assumptions.length > 0 && (
                      <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5 text-[11px] text-slate-400">
                        <strong className="text-slate-200">Asumsi:</strong>{" "}
                        {p.assumptions.join(" • ")}
                      </div>
                    )}

                    {Array.isArray(p.sources) && p.sources.length > 0 && (
                      <details className="rounded-xl bg-slate-950/50 border border-slate-800/80 px-2.5 py-2">
                        <summary className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer select-none">
                          Lihat sumber ({p.sources.length})
                        </summary>
                        <div className="space-y-1.5 mt-2 pt-2 border-t border-slate-800/70">
                          {p.sources.map((s: any, idx: number) => (
                            <div key={idx} className="text-[11px] text-slate-300 flex items-start gap-2">
                              <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-orange-300 shrink-0">
                                {s.kind || "ref"}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold break-words">{s.title}</div>
                                {s.keyFinding && <div className="text-slate-400 break-words">{s.keyFinding}</div>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {/* Before / After Preview or Edit */}
                    {isEdit ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"
                        />
                        <textarea
                          rows={6}
                          value={editPayload}
                          onChange={(e) => setEditPayload(e.target.value)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-[11px] font-mono text-emerald-300"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                        <div className="text-[10px] text-emerald-400 font-mono uppercase">
                          Usulan AI
                        </div>
                        <div className="space-y-2 text-xs text-slate-200 max-h-96 overflow-y-auto pr-1">
                          {p.proposedAction === "create_content_brief" && p.payload && (
                            <>
                              {p.payload.format && (
                                <div>
                                  <span className="text-slate-400">Format: </span>
                                  <span className="font-semibold text-white">{String(p.payload.format)}</span>
                                </div>
                              )}
                              {p.payload.hook && (
                                <div>
                                  <div className="text-[10px] uppercase text-slate-400">Hook</div>
                                  <p className="whitespace-pre-wrap break-words text-emerald-200">{String(p.payload.hook)}</p>
                                </div>
                              )}
                              {p.payload.scriptOutline && (
                                <div>
                                  <div className="text-[10px] uppercase text-slate-400">Outline Skrip</div>
                                  <p className="whitespace-pre-wrap break-words leading-relaxed">{String(p.payload.scriptOutline)}</p>
                                </div>
                              )}
                            </>
                          )}
                          {p.proposedAction === "create_tasks" && Array.isArray(p.payload?.tasks) && (
                            <div className="space-y-1.5">
                              {p.payload.tasks.map((t: any, idx: number) => (
                                <div key={idx} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-0.5">
                                  <div className="font-semibold text-white break-words">
                                    {idx + 1}. {t.title}
                                  </div>
                                  {t.description && (
                                    <p className="text-[11px] text-slate-400 whitespace-pre-wrap break-words">{t.description}</p>
                                  )}
                                  <div className="text-[10px] text-slate-500">
                                    Prioritas: {t.priority || "medium"} • Estimasi: {t.estimatedMinutes || 0} menit
                                    {t.isNextAction ? " • Next Action" : ""}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          {p.proposedAction === "create_bom_items" && Array.isArray(p.payload?.items) && (
                            <div className="space-y-1.5">
                              {p.payload.items.map((item: any, idx: number) => (
                                <div key={idx} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                                  <div className="font-semibold text-white break-words">{item.customName}</div>
                                  <div className="text-[11px] text-slate-400">
                                    Qty: {item.requiredQty} {item.unit} • Est: Rp{Number(item.estimatedUnitPrice || 0).toLocaleString("id-ID")} • belum punya
                                  </div>
                                  {item.notes && <div className="text-[11px] text-slate-500 break-words">{item.notes}</div>}
                                </div>
                              ))}
                            </div>
                          )}
                          {p.proposedAction !== "create_content_brief" &&
                            p.proposedAction !== "create_tasks" &&
                            p.proposedAction !== "create_bom_items" && (
                              <div className="space-y-1.5">
                                {Object.entries(p.payload || {}).map(([k, v]) => (
                                  <div key={k}>
                                    <div className="text-[10px] uppercase text-slate-400">{k}</div>
                                    <div className="whitespace-pre-wrap break-words text-slate-200">
                                      {typeof v === "string"
                                        ? v
                                        : Array.isArray(v)
                                          ? v.map((x) => (typeof x === "string" ? `• ${x}` : JSON.stringify(x))).join("\n")
                                          : JSON.stringify(v, null, 2)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleDecision(p.id, "approve")}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve & Apply</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEdit) {
                            handleDecision(p.id, "edit");
                          } else {
                            setEditingId(p.id);
                            setEditTitle(p.title);
                            setEditPayload(JSON.stringify(p.payload, null, 2));
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEdit ? "Save Edit" : "Edit"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(p.id, "reject")}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Approval History */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>Approval History ({history.length})</span>
          </div>
          <div className="space-y-1.5">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-white">{h.title}</span>
                  <span className="text-slate-400 ml-2">({h.proposedAction})</span>
                </div>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                    h.status === "applied"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  }`}
                >
                  {h.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ForgeShell>
  );
}
