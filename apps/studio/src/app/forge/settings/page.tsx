"use client";

import React, { useEffect, useState } from "react";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { Download, Upload, Save, Shield, Cpu } from "lucide-react";

export default function ForgeSettingsPage() {
  const { data, refresh, showToast, setActiveContext } = useForge();

  const [aiModel, setAiModel] = useState("goo-copilot-hybrid");
  const [enableLocalAi, setEnableLocalAi] = useState(false);
  const [localEndpoint, setLocalEndpoint] = useState("http://localhost:11434");
  const [defaultIdeaView, setDefaultIdeaView] = useState("list");
  const [defaultTaskView, setDefaultTaskView] = useState("list");
  const [restoreJson, setRestoreJson] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setActiveContext({
      contextType: "global",
      contextId: null,
      label: "GooForge Settings & Backup",
    });
  }, [setActiveContext]);

  useEffect(() => {
    if (data.preferences) {
      setAiModel(data.preferences.aiPreferredModel || "goo-copilot-hybrid");
      setEnableLocalAi(Boolean(data.preferences.enableLocalAi));
      setLocalEndpoint(data.preferences.localAiEndpoint || "http://localhost:11434");
      setDefaultIdeaView(data.preferences.defaultIdeaView || "list");
      setDefaultTaskView(data.preferences.defaultTaskView || "list");
    }
  }, [data.preferences]);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/forge/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiPreferredModel: aiModel,
          enableLocalAi,
          localAiEndpoint: localEndpoint,
          defaultIdeaView,
          defaultTaskView,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast("Pengaturan GooForge disimpan.");
        await refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    const res = await fetch("/api/forge/settings");
    const json = await res.json();
    if (json.success && json.backup) {
      const blob = new Blob([JSON.stringify(json.backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gooforge-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Backup JSON berhasil diekspor.");
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreJson.trim()) return;
    try {
      const parsed = JSON.parse(restoreJson);
      const res = await fetch("/api/forge/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_backup", backup: parsed }),
      });
      const json = await res.json();
      if (json.success) {
        setRestoreJson("");
        showToast(`Recovery selesai (${json.restoredCount} entitas diperiksa).`);
        await refresh();
      } else {
        showToast(json.error || "Gagal restore backup.");
      }
    } catch {
      showToast("Format JSON backup tidak valid.");
    }
  };

  return (
    <ForgeShell
      title="GooForge Settings, AI Gateway & Backup"
      subtitle="Konfigurasi model AI (Cloud / Ollama Local), preferensi workspace, audit trail, dan backup & recovery."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Preferences & AI Routing */}
        <form
          onSubmit={handleSavePrefs}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Cpu className="w-4 h-4 text-orange-400" />
            <span>Preferensi Workspace & AI Model Routing</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-400">Default Ideas View</label>
              <select
                value={defaultIdeaView}
                onChange={(e) => setDefaultIdeaView(e.target.value)}
                className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="list">List & Detail</option>
                <option value="kanban">Kanban</option>
                <option value="mindmap">Mind Map</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Default Tasks View</label>
              <select
                value={defaultTaskView}
                onChange={(e) => setDefaultTaskView(e.target.value)}
                className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="list">List</option>
                <option value="kanban">Kanban</option>
                <option value="calendar">Calendar</option>
                <option value="timeline">Timeline</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-400">AI Gateway Preferred Model</label>
            <select
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
            >
              <option value="goo-copilot-hybrid">GooOS Copilot Hybrid (Cloud + Fallback)</option>
              <option value="ollama-local">Ollama Local Inference</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={enableLocalAi}
              onChange={(e) => setEnableLocalAi(e.target.checked)}
            />
            <span>Aktifkan Local AI Endpoint (Ollama) bila tersedia</span>
          </label>

          <div>
            <label className="text-[11px] text-slate-400">Local Inference URL</label>
            <input
              type="text"
              value={localEndpoint}
              onChange={(e) => setLocalEndpoint(e.target.value)}
              className="w-full mt-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
          </button>
        </form>

        {/* Backup & Recovery */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-white">Backup & Recovery Workspace</div>
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON Backup</span>
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Ekspor seluruh Ideas, Projects, Tasks, BOM, Experiments, Knowledge Docs, Mind Map, dan Content ke file JSON, atau tempelkan payload backup untuk recovery non-destruktif.
          </p>
          <textarea
            rows={5}
            value={restoreJson}
            onChange={(e) => setRestoreJson(e.target.value)}
            placeholder="Tempel isi file JSON backup GooForge di sini untuk recovery..."
            className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] font-mono text-slate-200"
          />
          <button
            type="button"
            onClick={handleRestoreBackup}
            disabled={!restoreJson.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Jalankan Restore Verification</span>
          </button>
        </div>

        {/* Audit Trail */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Shield className="w-4 h-4 text-sky-400" />
            <span>Audit Trail ({data.auditEvents.length} events terbaru)</span>
          </div>
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {data.auditEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-orange-300 mr-2">
                    {ev.entityType}:{ev.action}
                  </span>
                  <span className="text-slate-200">{ev.summary}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {new Date(ev.createdAt).toLocaleString("id-ID")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ForgeShell>
  );
}
