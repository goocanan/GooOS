"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { COMPONENT_CATEGORIES, formatCurrencyIDR } from "@/lib/forge/types";
import {
  RefreshCw,
  Plus,
  Download,
  Cpu,
  Layers,
  ExternalLink,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export default function ForgeBomPage() {
  const searchParams = useSearchParams();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [tab, setTab] = useState<"bom" | "catalog" | "buy">("bom");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [syncing, setSyncing] = useState(false);

  // Add BOM item
  const [bomModalOpen, setBomModalOpen] = useState(false);
  const [bomItemType, setBomItemType] = useState<"assembly" | "subassembly" | "component">("component");
  const [bomParentId, setBomParentId] = useState("");
  const [bomComponentId, setBomComponentId] = useState("");
  const [bomCustomName, setBomCustomName] = useState("");
  const [bomQty, setBomQty] = useState("1");
  const [bomUnit, setBomUnit] = useState("pcs");
  const [bomEstPrice, setBomEstPrice] = useState("0");
  const [bomNotes, setBomNotes] = useState("");

  // Add Component
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [compName, setCompName] = useState("");
  const [compCat, setCompCat] = useState(COMPONENT_CATEGORIES[0]);
  const [compMfr, setCompMfr] = useState("");
  const [compPn, setCompPn] = useState("");
  const [compUnit, setCompUnit] = useState("pcs");
  const [compPrice, setCompPrice] = useState("0");
  const [compStock, setCompStock] = useState("");
  const [compSupplier, setCompSupplier] = useState("");
  const [compDatasheet, setCompDatasheet] = useState("");
  const [compSearch, setCompSearch] = useState("");

  // GooFlow Lookup Modal
  const [gooflowLookupOpen, setGooflowLookupOpen] = useState(false);
  const [gooflowItems, setGooflowItems] = useState<any[]>([]);

  useEffect(() => {
    const pParam = searchParams.get("project");
    if (pParam) setSelectedProjectId(pParam);
    else if (!selectedProjectId && data.projects.length > 0)
      setSelectedProjectId(data.projects[0].id);

    if (searchParams.get("new") === "1") {
      setTab("catalog");
      setCompModalOpen(true);
    }
    if (searchParams.get("component")) {
      setTab("catalog");
    }
  }, [searchParams, data.projects, selectedProjectId]);

  useEffect(() => {
    setActiveContext({
      contextType: "bom",
      contextId: selectedProjectId || null,
      label: "Components & Hierarchical BOM",
    });
  }, [selectedProjectId, setActiveContext]);

  const compMap = useMemo(
    () => new Map(data.components.map((c) => [c.id, c])),
    [data.components]
  );

  const projectBom = useMemo(
    () =>
      data.bomItems
        .filter((b) => b.projectId === selectedProjectId)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [data.bomItems, selectedProjectId]
  );

  const estimatedTotal = useMemo(
    () =>
      projectBom.reduce(
        (sum, b) =>
          b.itemType === "component"
            ? sum + Number(b.requiredQty || 0) * Number(b.estimatedUnitPrice || 0)
            : sum,
        0
      ),
    [projectBom]
  );

  const actualTotal = useMemo(
    () =>
      projectBom.reduce(
        (sum, b) =>
          b.itemType === "component"
            ? sum + Number(b.actualUsedQty || 0) * Number(b.actualUnitPrice || 0)
            : sum,
        0
      ),
    [projectBom]
  );

  const filteredComponents = useMemo(() => {
    const q = compSearch.toLowerCase().trim();
    return data.components.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.partNumber || "").toLowerCase().includes(q) ||
        (c.category || "").toLowerCase().includes(q)
    );
  }, [data.components, compSearch]);

  const handleSyncGooFlow = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/forge/components", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_gooflow_stock" }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(
          `Sinkronisasi GooFlow selesai (${json.syncedCount} komponen cocok terupdate).`
        );
        await refresh();
      } else {
        showToast(json.error || "Gagal sinkronisasi GooFlow.");
      }
    } finally {
      setSyncing(false);
    }
  };

  const openGooFlowPicker = async () => {
    const res = await fetch("/api/forge/components?includeGooFlow=1");
    const json = await res.json();
    if (json.success) {
      setGooflowItems(json.gooflowCatalog || []);
      setGooflowLookupOpen(true);
    }
  };

  const handleImportFromGooFlow = async (gfItem: any) => {
    const res = await fetch("/api/forge/components", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: gfItem.name,
        category: gfItem.category,
        unit: gfItem.unit,
        estimatedPrice: gfItem.unitPrice,
        manualStockQty: gfItem.qty,
        preferredSupplier: gfItem.storeName || "GooFlow Inventory",
        stockReference: `GooFlow (${gfItem.externalType})`,
        externalApp: "GooFlow",
        externalId: gfItem.externalId,
      }),
    });
    const json = await res.json();
    if (json.success) {
      showToast(`'${gfItem.name}' di-link dari GooFlow!`);
      await refresh();
    }
  };

  const handleCreateBomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const comp = bomComponentId ? compMap.get(bomComponentId) : null;
    const res = await fetch("/api/forge/bom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: selectedProjectId,
        parentBomId: bomParentId || null,
        componentId: bomComponentId || null,
        customName: bomCustomName.trim() || comp?.name || "New BOM Line",
        itemType: bomItemType,
        unit: comp?.unit || bomUnit,
        requiredQty: Number(bomQty) || 1,
        estimatedUnitPrice:
          Number(bomEstPrice) > 0 ? Number(bomEstPrice) : comp?.estimatedPrice || 0,
        actualUnitPrice:
          Number(bomEstPrice) > 0 ? Number(bomEstPrice) : comp?.estimatedPrice || 0,
        stockStatus: comp?.stockSource === "gooflow" ? "gooflow_synced" : "manual_estimate",
        notes: bomNotes.trim() || null,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setBomModalOpen(false);
      setBomCustomName("");
      setBomComponentId("");
      showToast("Item BOM ditambahkan.");
      await refresh();
    }
  };

  const handlePatchBomItem = async (id: string, patch: Record<string, any>) => {
    const res = await fetch(`/api/forge/bom/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = await res.json();
    if (json.success) {
      showToast("BOM diperbarui.");
      await refresh();
    }
  };

  const handleCreateComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    const res = await fetch("/api/forge/components", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: compName.trim(),
        category: compCat,
        manufacturer: compMfr.trim() || null,
        partNumber: compPn.trim() || null,
        unit: compUnit,
        estimatedPrice: Number(compPrice) || 0,
        manualStockQty: compStock === "" ? null : Number(compStock),
        preferredSupplier: compSupplier.trim() || null,
        datasheetUrl: compDatasheet.trim() || null,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setCompModalOpen(false);
      setCompName("");
      setCompMfr("");
      setCompPn("");
      showToast("Komponen ditambahkan ke Catalog.");
      await refresh();
    }
  };

  const handleExportBomCsv = () => {
    const rows = [
      ["Level", "Item Name", "Type", "Unit", "Required Qty", "Est Unit Price", "Est Total", "Actual Qty", "Actual Unit Price", "Actual Total", "Stock Source"],
      ...projectBom.map((b) => {
        const comp = b.componentId ? compMap.get(b.componentId) : null;
        const name = comp?.name || b.customName || b.id;
        const estSum = Number(b.requiredQty || 0) * Number(b.estimatedUnitPrice || 0);
        const actSum = Number(b.actualUsedQty || 0) * Number(b.actualUnitPrice || 0);
        return [
          b.parentBomId ? "Child" : "Root",
          `"${String(name).replace(/"/g, '""')}"`,
          b.itemType,
          b.unit,
          b.requiredQty,
          b.estimatedUnitPrice,
          estSum,
          b.actualUsedQty,
          b.actualUnitPrice,
          actSum,
          comp?.stockSource || b.stockStatus,
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gooforge-bom-${selectedProjectId || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toBuyList = useMemo(() => {
    const activeProjects = data.projects.filter((p) => p.status === "active");
    const activeProjectMap = new Map(activeProjects.map((p) => [p.id, p]));

    const grouped = new Map<
      string,
      {
        key: string;
        componentId: string | null;
        name: string;
        unit: string;
        requiredQty: number;
        unitPrice: number;
        stockQty: number | null;
        projectCodes: Set<string>;
      }
    >();

    for (const item of data.bomItems) {
      if (item.itemType !== "component") continue;
      const proj = activeProjectMap.get(item.projectId);
      if (!proj) continue;

      const comp = item.componentId ? compMap.get(item.componentId) : null;
      const unit = String(item.unit || comp?.unit || "pcs").trim().toLowerCase();
      const compKey = item.componentId
        ? `comp:${item.componentId}`
        : `custom:${String(item.customName || item.id).trim().toLowerCase()}`;
      const key = `${compKey}::${unit}`;

      const rawStock = comp?.externalStockQty;
      const compUnit = String(comp?.unit || unit).trim().toLowerCase();
      const hasKnownStock =
        comp != null &&
        rawStock !== null &&
        rawStock !== undefined &&
        String(rawStock) !== "" &&
        !Number.isNaN(Number(rawStock)) &&
        compUnit === unit;

      const existing = grouped.get(key);
      const itemQty = Number(item.requiredQty || 0);
      const itemPrice = Number(item.estimatedUnitPrice || comp?.estimatedPrice || 0);

      if (existing) {
        existing.requiredQty += itemQty;
        if (existing.unitPrice === 0 && itemPrice > 0) existing.unitPrice = itemPrice;
        existing.projectCodes.add(proj.code || proj.name);
      } else {
        grouped.set(key, {
          key,
          componentId: item.componentId || null,
          name: comp?.name || item.customName || item.id,
          unit,
          requiredQty: itemQty,
          unitPrice: itemPrice,
          stockQty: hasKnownStock ? Number(rawStock) : null,
          projectCodes: new Set([proj.code || proj.name]),
        });
      }
    }

    return Array.from(grouped.values())
      .map((entry) => {
        const isUnknownStock = entry.stockQty === null;
        const shortage = isUnknownStock
          ? null
          : Math.max(0, entry.requiredQty - entry.stockQty!);
        const estimatedCost = isUnknownStock
          ? entry.requiredQty * entry.unitPrice
          : shortage! * entry.unitPrice;
        return {
          ...entry,
          isUnknownStock,
          shortage,
          estimatedCost,
          projectList: Array.from(entry.projectCodes),
        };
      })
      .filter((entry) => entry.isUnknownStock || (entry.shortage ?? 0) > 0)
      .sort((a, b) => b.estimatedCost - a.estimatedCost);
  }, [data.projects, data.bomItems, compMap]);

  const toBuyTotalCost = useMemo(
    () => toBuyList.reduce((sum, item) => sum + item.estimatedCost, 0),
    [toBuyList]
  );

  // Group hierarchical BOM
  const rootItems = projectBom.filter((b) => !b.parentBomId);
  const childrenMap = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const b of projectBom) {
      if (b.parentBomId) {
        if (!map.has(b.parentBomId)) map.set(b.parentBomId, []);
        map.get(b.parentBomId)!.push(b);
      }
    }
    return map;
  }, [projectBom]);

  const renderBomRow = (b: any, depth: number) => {
    const comp = b.componentId ? compMap.get(b.componentId) : null;
    const subComp = b.substitutionComponentId ? compMap.get(b.substitutionComponentId) : null;
    const isContainer = b.itemType === "assembly" || b.itemType === "subassembly";
    const estCost = Number(b.requiredQty || 0) * Number(b.estimatedUnitPrice || 0);
    const actCost = Number(b.actualUsedQty || 0) * Number(b.actualUnitPrice || 0);
    const children = childrenMap.get(b.id) || [];

    return (
      <React.Fragment key={b.id}>
        <tr className="border-b border-slate-800/70 hover:bg-slate-900/60 text-xs">
          <td className="py-2.5 px-3">
            <div style={{ paddingLeft: `${depth * 18}px` }} className="flex items-center gap-2">
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                  isContainer
                    ? "bg-indigo-500/20 text-indigo-300"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                {b.itemType}
              </span>
              <div>
                <div className="font-semibold text-white">
                  {comp?.name || b.customName || "Unnamed Item"}
                </div>
                {subComp && (
                  <div className="text-[10px] text-amber-300">Sub: {subComp.name}</div>
                )}
                {b.notes && <div className="text-[10px] text-slate-500">{b.notes}</div>}
              </div>
            </div>
          </td>
          <td className="py-2.5 px-2">
            {comp ? (
              comp.stockSource === "gooflow" ? (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" />
                  GooFlow: {comp.manualStockQty ?? "?"} {comp.unit}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  <AlertTriangle className="w-3 h-3" />
                  Manual Est ({comp.manualStockQty ?? "N/A"})
                </span>
              )
            ) : (
              <span className="text-[10px] text-slate-500">Group</span>
            )}
          </td>
          <td className="py-2.5 px-2 font-mono text-right">
            {!isContainer && `${b.requiredQty} ${b.unit}`}
          </td>
          <td className="py-2.5 px-2 font-mono text-right text-slate-300">
            {!isContainer && formatCurrencyIDR(b.estimatedUnitPrice)}
          </td>
          <td className="py-2.5 px-2 font-mono text-right font-semibold text-white">
            {!isContainer && formatCurrencyIDR(estCost)}
          </td>
          <td className="py-2.5 px-2 font-mono text-right">
            {!isContainer && (
              <input
                type="number"
                defaultValue={b.actualUsedQty}
                onBlur={(e) =>
                  handlePatchBomItem(b.id, { actualUsedQty: Number(e.target.value) || 0 })
                }
                className="w-16 rounded bg-slate-950 border border-slate-800 px-1.5 py-0.5 text-right text-xs text-emerald-300"
              />
            )}
          </td>
          <td className="py-2.5 px-2 font-mono text-right">
            {!isContainer && formatCurrencyIDR(actCost)}
          </td>
          <td className="py-2.5 px-2 text-right">
            <button
              type="button"
              onClick={async () => {
                await fetch(`/api/forge/bom/${b.id}`, { method: "DELETE" });
                showToast("Baris BOM dihapus.");
                await refresh();
              }}
              className="text-slate-500 hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </td>
        </tr>
        {children.map((ch) => renderBomRow(ch, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <ForgeShell
      title="Components & Hierarchical BOM"
      subtitle="GooForge mencatat kebutuhan BOM Proyek — GooFlow tetap menjadi source of truth untuk stok fisik & transaksi pembelian."
    >
      <div className="space-y-4">
        {/* Top Mode Tabs + GooFlow Sync */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab("bom")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "bom" ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5 inline mr-1" />
              Project BOM ({projectBom.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("catalog")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "catalog" ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <Cpu className="w-3.5 h-3.5 inline mr-1" />
              Component Catalog ({data.components.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("buy")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "buy" ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />
              Harus Dibeli ({toBuyList.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSyncGooFlow}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>Sync GooFlow Stock</span>
            </button>
            <button
              type="button"
              onClick={openGooFlowPicker}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <span>Lookup GooFlow Assets</span>
            </button>
            <button
              type="button"
              onClick={() => setAiPanelOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
            >
              <span>AI BOM Assist</span>
            </button>
          </div>
        </div>

        {/* PROJECT BOM TAB */}
        {tab === "buy" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-white">Harus Dibeli (Proyek Aktif)</h2>
                <p className="text-xs text-slate-400">
                  Total kebutuhan komponen dari proyek berstatus aktif dikurangi stok sekali per komponen &amp; satuan.
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                <span className="text-slate-400">Total Estimasi Biaya: </span>
                <span className="font-mono font-bold text-orange-400">
                  {formatCurrencyIDR(toBuyTotalCost)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Komponen</th>
                    <th className="py-3 px-4">Proyek Aktif</th>
                    <th className="py-3 px-4 text-right">Dibutuhkan</th>
                    <th className="py-3 px-4 text-right">Stok</th>
                    <th className="py-3 px-4 text-right">Kurang</th>
                    <th className="py-3 px-4 text-right">Estimasi Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {toBuyList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                        Semua kebutuhan komponen proyek aktif tercukupi.
                      </td>
                    </tr>
                  ) : (
                    toBuyList.map((item) => (
                      <tr key={item.key} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4 font-semibold text-white">{item.name}</td>
                        <td className="py-3 px-4 text-slate-400">
                          {item.projectList.join(", ")}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-200">
                          {item.requiredQty} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {item.isUnknownStock ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              cek stok
                            </span>
                          ) : (
                            <span className="text-slate-300">
                              {item.stockQty} {item.unit}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-rose-400">
                          {item.isUnknownStock ? "cek stok" : `${item.shortage} ${item.unit}`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-white">
                          {formatCurrencyIDR(item.estimatedCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "bom" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-wrap">
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white font-semibold"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
                <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <span className="text-slate-400">Estimated BOM Cost: </span>
                  <span className="font-mono font-bold text-white">
                    {formatCurrencyIDR(estimatedTotal)}
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <span className="text-slate-400">Actual Used Cost: </span>
                  <span className="font-mono font-bold text-emerald-400">
                    {formatCurrencyIDR(actualTotal)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportBomCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBomModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Item BOM</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                    <th className="py-2.5 px-3">Hierarchy & Item</th>
                    <th className="py-2.5 px-2">Stock & Source</th>
                    <th className="py-2.5 px-2 text-right">Req Qty</th>
                    <th className="py-2.5 px-2 text-right">Est Price</th>
                    <th className="py-2.5 px-2 text-right">Est Total</th>
                    <th className="py-2.5 px-2 text-right">Actual Used</th>
                    <th className="py-2.5 px-2 text-right">Actual Total</th>
                    <th className="py-2.5 px-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {rootItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                        BOM proyek ini masih kosong. Tambahkan Assembly atau Component di kanan atas.
                      </td>
                    </tr>
                  ) : (
                    rootItems.map((b) => renderBomRow(b, 0))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* COMPONENT CATALOG TAB */}
        {tab === "catalog" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={compSearch}
                onChange={(e) => setCompSearch(e.target.value)}
                placeholder="Cari komponen, part number, atau kategori..."
                className="w-full sm:w-80 rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setCompModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Komponen Baru</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredComponents.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">{c.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {c.category} {c.partNumber ? `• ${c.partNumber}` : ""}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded border shrink-0 ${
                        c.stockSource === "gooflow"
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {c.stockSource === "gooflow" ? "GooFlow Synced" : "Manual Estimate"}
                    </span>
                  </div>
                  {c.description && (
                    <p className="text-[11px] text-slate-400 line-clamp-2">{c.description}</p>
                  )}
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/70">
                    <span className="font-mono text-white font-bold">
                      {formatCurrencyIDR(c.estimatedPrice)} / {c.unit}
                    </span>
                    <span className="text-[11px] text-slate-300">
                      Stok: {c.manualStockQty ?? "N/A"} {c.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{c.preferredSupplier || "Supplier bebas"}</span>
                    {c.datasheetUrl && (
                      <a
                        href={c.datasheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        Datasheet <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add BOM Item Modal */}
      {bomModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Tambah Baris BOM</h2>
              <button type="button" onClick={() => setBomModalOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBomItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={bomItemType}
                  onChange={(e) => setBomItemType(e.target.value as any)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="component">Component</option>
                  <option value="assembly">Assembly Group</option>
                  <option value="subassembly">Subassembly Group</option>
                </select>
                <select
                  value={bomParentId}
                  onChange={(e) => setBomParentId(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-300"
                >
                  <option value="">Root Level</option>
                  {projectBom
                    .filter((b) => b.itemType !== "component")
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        Di bawah: {b.customName}
                      </option>
                    ))}
                </select>
              </div>
              {bomItemType === "component" && (
                <select
                  value={bomComponentId}
                  onChange={(e) => {
                    setBomComponentId(e.target.value);
                    const found = compMap.get(e.target.value);
                    if (found) {
                      setBomEstPrice(String(found.estimatedPrice));
                      setBomUnit(found.unit);
                    }
                  }}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                >
                  <option value="">Pilih dari Component Catalog (atau isi custom)...</option>
                  {data.components.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatCurrencyIDR(c.estimatedPrice)}/{c.unit})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                value={bomCustomName}
                onChange={(e) => setBomCustomName(e.target.value)}
                placeholder={
                  bomItemType === "component"
                    ? "Nama custom (jika tidak memilih dari catalog)"
                    : "Nama Assembly / Subassembly"
                }
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              {bomItemType === "component" && (
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={bomQty}
                    onChange={(e) => setBomQty(e.target.value)}
                    placeholder="Qty"
                    className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={bomUnit}
                    onChange={(e) => setBomUnit(e.target.value)}
                    placeholder="Unit"
                    className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={bomEstPrice}
                    onChange={(e) => setBomEstPrice(e.target.value)}
                    placeholder="Est Harga"
                    className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                  />
                </div>
              )}
              <input
                type="text"
                value={bomNotes}
                onChange={(e) => setBomNotes(e.target.value)}
                placeholder="Catatan BOM (opsional)"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBomModalOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">
                  Simpan BOM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Component Modal */}
      {compModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Tambah Komponen Baru</h2>
              <button type="button" onClick={() => setCompModalOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateComponent} className="space-y-3">
              <input
                required
                type="text"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Nama komponen"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <select
                value={compCat}
                onChange={(e) => setCompCat(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              >
                {COMPONENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={compMfr}
                  onChange={(e) => setCompMfr(e.target.value)}
                  placeholder="Manufacturer"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={compPn}
                  onChange={(e) => setCompPn(e.target.value)}
                  placeholder="Part Number"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  value={compPrice}
                  onChange={(e) => setCompPrice(e.target.value)}
                  placeholder="Est Harga"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={compUnit}
                  onChange={(e) => setCompUnit(e.target.value)}
                  placeholder="Unit (pcs/gram)"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  value={compStock}
                  onChange={(e) => setCompStock(e.target.value)}
                  placeholder="Est Stok"
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                type="text"
                value={compSupplier}
                onChange={(e) => setCompSupplier(e.target.value)}
                placeholder="Preferred Supplier"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={compDatasheet}
                onChange={(e) => setCompDatasheet(e.target.value)}
                placeholder="Datasheet URL (opsional)"
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCompModalOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold">
                  Simpan Komponen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GooFlow Live Lookup Modal */}
      {gooflowLookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-bold text-white">GooFlow Live Stock Lookup (Read-Only Reference)</h2>
                <p className="text-[11px] text-slate-400">
                  Pilih aset atau filamen dari GooFlow untuk ditautkan ke Component Catalog GooForge.
                </p>
              </div>
              <button type="button" onClick={() => setGooflowLookupOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto space-y-2">
              {gooflowItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">Tidak ada data inventaris GooFlow.</p>
              ) : (
                gooflowItems.map((gf) => (
                  <div
                    key={gf.externalId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{gf.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {gf.category} • Stok GooFlow: {gf.qty} {gf.unit} • {formatCurrencyIDR(gf.unitPrice)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleImportFromGooFlow(gf)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Link ke GooForge
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </ForgeShell>
  );
}
