"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ForgeShell } from "@/components/forge/ForgeShell";
import { useForge } from "@/components/forge/ForgeProvider";
import { GRAPH_RELATION_TYPES } from "@/lib/forge/types";
import {
  ZoomIn,
  ZoomOut,
  Plus,
  Link2,
  Sparkles,
  ExternalLink,
  Trash2,
  Search,
} from "lucide-react";

const NODE_COLORS: Record<string, string> = {
  idea: "#f59e0b",
  project: "#10b981",
  task: "#38bdf8",
  component: "#06b6d4",
  document: "#a855f7",
  experiment: "#fb7185",
  research: "#818cf8",
  content: "#f97316",
  reference: "#eab308",
  free_node: "#94a3b8",
};

export default function ForgeGraphPage() {
  const router = useRouter();
  const { data, refresh, showToast, setActiveContext, setAiPanelOpen } = useForge();

  const [mode, setMode] = useState<"all" | "knowledge_graph" | "mind_map">("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Canvas Zoom & Pan
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const [localPositions, setLocalPositions] = useState<Record<string, { x: number; y: number }>>({});

  // Quick add Free Node / Edge
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [newNodeGroup, setNewNodeGroup] = useState("Brainstorm");
  const [edgeTargetId, setEdgeTargetId] = useState("");
  const [edgeRelation, setEdgeRelation] = useState("related_to");

  useEffect(() => {
    setActiveContext({
      contextType: "graph",
      contextId: selectedNodeId,
      label: "Mind Map & Knowledge Graph",
    });
  }, [selectedNodeId, setActiveContext]);

  const visibleNodes = useMemo(() => {
    const q = search.toLowerCase().trim();
    return data.graphNodes.filter((n) => {
      if (mode === "mind_map" && n.nodeType !== "free_node" && n.nodeType !== "idea") return false;
      if (mode === "knowledge_graph" && n.nodeType === "free_node") return false;
      if (typeFilter !== "all" && n.nodeType !== typeFilter) return false;
      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        (n.groupName || "").toLowerCase().includes(q)
      );
    });
  }, [data.graphNodes, mode, typeFilter, search]);

  const visibleNodeSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () =>
      data.graphEdges.filter(
        (e) => visibleNodeSet.has(e.sourceNodeId) && visibleNodeSet.has(e.targetNodeId)
      ),
    [data.graphEdges, visibleNodeSet]
  );

  const selectedNode = useMemo(
    () => data.graphNodes.find((n) => n.id === selectedNodeId) || null,
    [data.graphNodes, selectedNodeId]
  );

  const highlightedEdgeSet = useMemo(() => {
    if (!selectedNodeId) return new Set<string>();
    return new Set(
      visibleEdges
        .filter((e) => e.sourceNodeId === selectedNodeId || e.targetNodeId === selectedNodeId)
        .map((e) => e.id)
    );
  }, [visibleEdges, selectedNodeId]);

  const getNodePos = (node: any) => {
    const lp = localPositions[node.id];
    return lp ? lp : { x: Number(node.posX) || 240, y: Number(node.posY) || 180 };
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.target === e.currentTarget) {
      setIsPanning(true);
      dragStartRef.current = { x: e.clientX, y: e.clientY, origX: pan.x, origY: pan.y };
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (draggingNodeId) {
      const dx = (e.clientX - dragStartRef.current.x) / zoom;
      const dy = (e.clientY - dragStartRef.current.y) / zoom;
      setLocalPositions((prev) => ({
        ...prev,
        [draggingNodeId]: {
          x: Math.round(dragStartRef.current.origX + dx),
          y: Math.round(dragStartRef.current.origY + dy),
        },
      }));
    } else if (isPanning) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setPan({ x: dragStartRef.current.origX + dx, y: dragStartRef.current.origY + dy });
    }
  };

  const handleSvgMouseUp = async () => {
    if (draggingNodeId) {
      const id = draggingNodeId;
      setDraggingNodeId(null);
      const pos = localPositions[id];
      if (pos) {
        await fetch("/api/forge/graph", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, posX: pos.x, posY: pos.y }),
        });
      }
    }
    setIsPanning(false);
  };

  const handleAddFreeNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;
    const res = await fetch("/api/forge/graph", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "node",
        nodeType: "free_node",
        label: newNodeLabel.trim(),
        groupName: newNodeGroup,
        color: NODE_COLORS.free_node,
        posX: 300 + Math.round(Math.random() * 200),
        posY: 200 + Math.round(Math.random() * 180),
      }),
    });
    const json = await res.json();
    if (json.success) {
      setNewNodeLabel("");
      setSelectedNodeId(json.data.id);
      showToast("Free node Mind Map ditambahkan.");
      await refresh();
    }
  };

  const handleAddEdge = async () => {
    if (!selectedNodeId || !edgeTargetId || selectedNodeId === edgeTargetId) return;
    const res = await fetch("/api/forge/graph", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "edge",
        sourceNodeId: selectedNodeId,
        targetNodeId: edgeTargetId,
        relationType: edgeRelation,
        label:
          GRAPH_RELATION_TYPES.find((r) => r.id === edgeRelation)?.label || edgeRelation,
      }),
    });
    const json = await res.json();
    if (json.success) {
      setEdgeTargetId("");
      showToast("Relasi graf ditambahkan.");
      await refresh();
    }
  };

  const navigateToObject = (node: any) => {
    if (!node.entityId) return;
    if (node.nodeType === "idea") router.push(`/forge/ideas?id=${node.entityId}`);
    else if (node.nodeType === "project") router.push(`/forge/projects?id=${node.entityId}`);
    else if (node.nodeType === "component") router.push(`/forge/bom?component=${node.entityId}`);
    else if (node.nodeType === "document") router.push(`/forge/knowledge?id=${node.entityId}`);
    else if (node.nodeType === "content") router.push(`/forge/content?id=${node.entityId}`);
    else if (node.nodeType === "experiment") router.push("/forge/experiments");
  };

  return (
    <ForgeShell
      title="Mind Map & Knowledge Graph"
      subtitle="Dua sistem saling melengkapi: Free-form Mind Map untuk brainstorming dan Knowledge Graph antarobjek nyata GooForge."
    >
      <div className="space-y-4">
        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-xl">
            {[
              { id: "all", label: "Unified Graph" },
              { id: "knowledge_graph", label: "Knowledge Graph" },
              { id: "mind_map", label: "Mind Map" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === m.id ? "bg-orange-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari node / group..."
                className="pl-8 pr-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">Semua Tipe Node</option>
              {Object.keys(NODE_COLORS).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAiPanelOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600/20 border border-indigo-500/30 text-indigo-300 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Map Suggest</span>
            </button>
          </div>
        </div>

        {/* Add Free Node Bar */}
        <form
          onSubmit={handleAddFreeNode}
          className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={newNodeLabel}
            onChange={(e) => setNewNodeLabel(e.target.value)}
            placeholder="Tambah Mind Map Free Node (tidak harus menjadi objek formal)..."
            className="flex-1 min-w-[220px] rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
          />
          <input
            type="text"
            value={newNodeGroup}
            onChange={(e) => setNewNodeGroup(e.target.value)}
            placeholder="Cluster / Group"
            className="w-36 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Free Node</span>
          </button>
        </form>

        {/* Interactive Graph Canvas + Node Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden relative h-[540px]">
            <svg
              className="w-full h-full cursor-grab active:cursor-grabbing select-none"
              onMouseDown={handleSvgMouseDown}
              onMouseMove={handleSvgMouseMove}
              onMouseUp={handleSvgMouseUp}
            >
              <defs>
                <marker
                  id="arrow"
                  viewBox="0 0 10 10"
                  refX="18"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                </marker>
              </defs>
              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Edges */}
                {visibleEdges.map((edge) => {
                  const src = visibleNodes.find((n) => n.id === edge.sourceNodeId);
                  const tgt = visibleNodes.find((n) => n.id === edge.targetNodeId);
                  if (!src || !tgt) return null;
                  const p1 = getNodePos(src);
                  const p2 = getNodePos(tgt);
                  const highlighted = highlightedEdgeSet.has(edge.id);
                  const midX = (p1.x + p2.x) / 2;
                  const midY = (p1.y + p2.y) / 2;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={highlighted ? "#f97316" : "#334155"}
                        strokeWidth={highlighted ? 2.5 : 1.5}
                        markerEnd={edge.isDirectional ? "url(#arrow)" : undefined}
                      />
                      <text
                        x={midX}
                        y={midY - 6}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] font-mono pointer-events-none"
                      >
                        {edge.label || edge.relationType}
                      </text>
                    </g>
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((node) => {
                  const pos = getNodePos(node);
                  const color = node.color || NODE_COLORS[node.nodeType] || "#94a3b8";
                  const selected = node.id === selectedNodeId;
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      className="cursor-pointer"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                        setDraggingNodeId(node.id);
                        dragStartRef.current = {
                          x: e.clientX,
                          y: e.clientY,
                          origX: pos.x,
                          origY: pos.y,
                        };
                      }}
                    >
                      <rect
                        x={-84}
                        y={-22}
                        width={168}
                        height={44}
                        rx={12}
                        fill="#0f172a"
                        stroke={selected ? "#f97316" : color}
                        strokeWidth={selected ? 2.5 : 1.5}
                      />
                      <circle cx={-68} cy={0} r={5} fill={color} />
                      <text
                        x={-56}
                        y={-3}
                        className="fill-white text-[10px] font-bold"
                      >
                        {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                      </text>
                      <text
                        x={-56}
                        y={11}
                        className="fill-slate-400 text-[8px] font-mono uppercase"
                      >
                        {node.nodeType} {node.groupName ? `• ${node.groupName}` : ""}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="absolute bottom-3 left-3 text-[10px] text-slate-400 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-800">
              Drag background untuk Pan • Drag Node untuk atur posisi • Zoom: {Math.round(zoom * 100)}%
            </div>
          </div>

          {/* Right Node Detail Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
            {!selectedNode ? (
              <div className="text-xs text-slate-500 py-10 text-center">
                Klik node pada kanvas untuk melihat detail, highlight relasi, atau menambah hubungan baru.
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-orange-300">
                      {selectedNode.nodeType}
                    </span>
                    <h3 className="text-sm font-bold text-white mt-1.5">{selectedNode.label}</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {selectedNode.summary || "Belum ada ringkasan."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/forge/graph?kind=node&id=${selectedNode.id}`, {
                        method: "DELETE",
                      });
                      setSelectedNodeId(null);
                      showToast("Node dihapus dari graf.");
                      await refresh();
                    }}
                    className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {selectedNode.entityId && (
                  <button
                    type="button"
                    onClick={() => navigateToObject(selectedNode)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Halaman Objek Terkait</span>
                  </button>
                )}

                {/* Connect Relationship */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-orange-400" />
                    <span>Tambah Relationship dari Node Ini</span>
                  </div>
                  <select
                    value={edgeRelation}
                    onChange={(e) => setEdgeRelation(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                  >
                    {GRAPH_RELATION_TYPES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={edgeTargetId}
                    onChange={(e) => setEdgeTargetId(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">Pilih target node...</option>
                    {data.graphNodes
                      .filter((n) => n.id !== selectedNode.id)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddEdge}
                    disabled={!edgeTargetId}
                    className="w-full px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    Hubungkan Node
                  </button>
                </div>

                {/* Connected Edges List */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <div className="text-[11px] font-bold text-slate-300">
                    Koneksi Aktif ({highlightedEdgeSet.size})
                  </div>
                  {visibleEdges
                    .filter((e) => highlightedEdgeSet.has(e.id))
                    .map((e) => {
                      const otherId =
                        e.sourceNodeId === selectedNode.id ? e.targetNodeId : e.sourceNodeId;
                      const other = data.graphNodes.find((n) => n.id === otherId);
                      return (
                        <div
                          key={e.id}
                          className="flex items-center justify-between text-[11px] rounded-lg bg-slate-950/70 px-2.5 py-1.5"
                        >
                          <span className="truncate text-slate-300">
                            <strong className="text-orange-300">{e.relationType}</strong> →{" "}
                            {other?.label || otherId}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/forge/graph?kind=edge&id=${e.id}`, {
                                method: "DELETE",
                              });
                              await refresh();
                            }}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ForgeShell>
  );
}
