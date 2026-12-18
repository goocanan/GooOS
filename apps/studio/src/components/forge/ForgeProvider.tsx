"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { DEFAULT_DASHBOARD_WIDGETS, ForgeDashboardWidgetPref } from "@/lib/forge/types";

export interface ForgeActiveContext {
  contextType:
    | "global"
    | "idea"
    | "project"
    | "task"
    | "bom"
    | "component"
    | "knowledge"
    | "content"
    | "graph"
    | "experiment";
  contextId?: string | null;
  label?: string;
}

export interface ForgeWorkspaceData {
  preferences: {
    theme: string;
    defaultIdeaView: string;
    defaultTaskView: string;
    aiPreferredModel: string;
    localAiEndpoint: string;
    enableLocalAi: boolean;
    dashboardWidgets: ForgeDashboardWidgetPref[];
  };
  ideas: any[];
  ideaRelationships: any[];
  projects: any[];
  milestones: any[];
  tasks: any[];
  components: any[];
  bomItems: any[];
  experiments: any[];
  knowledgeDocs: any[];
  knowledgeVersions: any[];
  graphNodes: any[];
  graphEdges: any[];
  contentPieces: any[];
  contentSnapshots: any[];
  aiProposals: any[];
  aiSuggestions: any[];
  notifications: any[];
  auditEvents: any[];
}

interface ForgeContextValue {
  data: ForgeWorkspaceData;
  loading: boolean;
  authenticated: boolean;
  isDemo: boolean;
  error: string | null;
  toast: string | null;
  showToast: (msg: string) => void;
  refresh: () => Promise<void>;
  activeContext: ForgeActiveContext;
  setActiveContext: (ctx: ForgeActiveContext) => void;
  aiPanelOpen: boolean;
  setAiPanelOpen: (open: boolean) => void;
  quickCaptureOpen: boolean;
  setQuickCaptureOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
}

const EMPTY_DATA: ForgeWorkspaceData = {
  preferences: {
    theme: "modern-dark",
    defaultIdeaView: "list",
    defaultTaskView: "list",
    aiPreferredModel: "goo-copilot-hybrid",
    localAiEndpoint: "http://localhost:11434",
    enableLocalAi: false,
    dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
  },
  ideas: [],
  ideaRelationships: [],
  projects: [],
  milestones: [],
  tasks: [],
  components: [],
  bomItems: [],
  experiments: [],
  knowledgeDocs: [],
  knowledgeVersions: [],
  graphNodes: [],
  graphEdges: [],
  contentPieces: [],
  contentSnapshots: [],
  aiProposals: [],
  aiSuggestions: [],
  notifications: [],
  auditEvents: [],
};

const ForgeContext = createContext<ForgeContextValue | null>(null);

export function ForgeProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<ForgeWorkspaceData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeContext, setActiveContext] = useState<ForgeActiveContext>({
    contextType: "global",
    contextId: null,
    label: "GooForge Workspace",
  });
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/forge/bootstrap", { cache: "no-store" });
      const json = await res.json();
      if (!json.success) {
        setError(json.error || "Gagal memuat data GooForge.");
        return;
      }
      setAuthenticated(Boolean(json.authenticated));
      setIsDemo(Boolean(json.isDemo));
      if (json.data) {
        setData({
          ...EMPTY_DATA,
          ...json.data,
          preferences: {
            ...EMPTY_DATA.preferences,
            ...(json.data.preferences || {}),
            dashboardWidgets:
              Array.isArray(json.data.preferences?.dashboardWidgets) &&
              json.data.preferences.dashboardWidgets.length > 0
                ? json.data.preferences.dashboardWidgets
                : DEFAULT_DASHBOARD_WIDGETS,
          },
        });
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Gagal terhubung ke server GooForge.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <ForgeContext.Provider
      value={{
        data,
        loading,
        authenticated,
        isDemo,
        error,
        toast,
        showToast,
        refresh,
        activeContext,
        setActiveContext,
        aiPanelOpen,
        setAiPanelOpen,
        quickCaptureOpen,
        setQuickCaptureOpen,
        searchOpen,
        setSearchOpen,
      }}
    >
      {children}
    </ForgeContext.Provider>
  );
}

export function useForge() {
  const ctx = useContext(ForgeContext);
  if (!ctx) {
    throw new Error("useForge must be used within ForgeProvider");
  }
  return ctx;
}
