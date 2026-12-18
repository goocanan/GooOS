export type ForgeIdeaStatus =
  | "inbox"
  | "reviewing"
  | "developing"
  | "ready"
  | "converted"
  | "on_hold"
  | "archived"
  | "rejected";

export type ForgePriority = "critical" | "high" | "medium" | "low";

export type ForgeIdeaRelationType =
  | "related_to"
  | "derived_from"
  | "alternative_to"
  | "inspired_by"
  | "solves_problem"
  | "part_of"
  | "depends_on";

export type ForgeProjectStatus =
  | "draft"
  | "planning"
  | "active"
  | "on_hold"
  | "completed"
  | "archived";

export type ForgeProjectTemplate =
  | "electronics"
  | "esp32_embedded"
  | "3d_printed_product"
  | "product_development"
  | "experimental"
  | "custom";

export type ForgeTaskStatus =
  | "backlog"
  | "todo"
  | "in_progress"
  | "blocked"
  | "done"
  | "cancelled";

export type ForgeContentWorkflowStatus =
  | "idea"
  | "angle"
  | "hook"
  | "script"
  | "pre_production"
  | "recording"
  | "editing"
  | "review"
  | "ready_to_publish"
  | "published";

export type ForgeAiCapability =
  | "idea_assistant"
  | "project_planner"
  | "technical_assistant"
  | "bom_assistant"
  | "content_assistant"
  | "knowledge_assistant"
  | "review_assistant";

export interface ForgeDashboardWidgetPref {
  id: string;
  label: string;
  visible: boolean;
  size: "sm" | "md" | "lg";
  order: number;
}

export const DEFAULT_DASHBOARD_WIDGETS: ForgeDashboardWidgetPref[] = [
  { id: "focus_today", label: "Focus Today", visible: true, size: "md", order: 0 },
  { id: "next_actions", label: "Next Actions", visible: true, size: "md", order: 1 },
  { id: "ai_suggestions", label: "AI Suggestions (Max 3)", visible: true, size: "md", order: 2 },
  { id: "active_projects", label: "Active Projects", visible: true, size: "lg", order: 3 },
  { id: "pending_ideas", label: "Pending Ideas (Inbox)", visible: true, size: "md", order: 4 },
  { id: "open_tasks", label: "Open Tasks", visible: true, size: "md", order: 5 },
  { id: "upcoming_milestones", label: "Upcoming Milestones", visible: true, size: "md", order: 6 },
  { id: "recent_activity", label: "Recent Activity", visible: true, size: "md", order: 7 },
];

export const IDEA_STATUS_META: Record<
  ForgeIdeaStatus,
  { label: string; badge: string }
> = {
  inbox: { label: "Inbox", badge: "bg-slate-800 text-slate-200 border-slate-700" },
  reviewing: { label: "Reviewing", badge: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  developing: { label: "Developing", badge: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  ready: { label: "Ready", badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  converted: { label: "Converted to Project", badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  on_hold: { label: "On Hold", badge: "bg-orange-500/15 text-orange-300 border-orange-500/30" },
  archived: { label: "Archived", badge: "bg-zinc-800 text-zinc-400 border-zinc-700" },
  rejected: { label: "Rejected", badge: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
};

export const PROJECT_STATUS_META: Record<
  ForgeProjectStatus,
  { label: string; badge: string }
> = {
  draft: { label: "Draft", badge: "bg-slate-800 text-slate-300 border-slate-700" },
  planning: { label: "Planning", badge: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  active: { label: "Active", badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  on_hold: { label: "On Hold", badge: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  completed: { label: "Completed", badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  archived: { label: "Archived", badge: "bg-zinc-800 text-zinc-400 border-zinc-700" },
};

export const PROJECT_TEMPLATE_META: Record<
  ForgeProjectTemplate,
  { label: string; icon: string; defaultMilestones: string[]; defaultScope: string }
> = {
  electronics: {
    label: "Electronics Project",
    icon: "🔌",
    defaultMilestones: ["Schematic & Power Budget", "Breadboard & Bench Test", "Enclosure & Assembly", "Validation"],
    defaultScope: "Circuit design, power regulation, component sourcing, safety test, enclosure assembly.",
  },
  esp32_embedded: {
    label: "ESP32 / Embedded Project",
    icon: "🎛️",
    defaultMilestones: ["Pinout & Peripheral Bring-up", "Firmware MVP", "3D Printed Housing", "Field Stress Test"],
    defaultScope: "MCU architecture, I2S/SPI/I2C drivers, firmware state machine, power management, housing.",
  },
  "3d_printed_product": {
    label: "3D Printed Product",
    icon: "🧊",
    defaultMilestones: ["CAD Concept & Tolerances", "Fitment Prototype", "Print Profile & Batching", "GooFlow Catalog Prep"],
    defaultScope: "Parametric CAD modeling, filament/nozzle tuning, assembly hardware, GooFlow packaging prep.",
  },
  product_development: {
    label: "Product Development",
    icon: "🚀",
    defaultMilestones: ["Requirements & Spec", "EVT Prototype", "DVT Costing & BOM", "Content & Launch Prep"],
    defaultScope: "End-to-end product validation from concept, BOM cost target, reliability test, to launch content.",
  },
  experimental: {
    label: "Experimental Project",
    icon: "🧪",
    defaultMilestones: ["Hypothesis & Setup", "Controlled Runs", "Data Capture & Conclusion"],
    defaultScope: "Exploratory engineering R&D to validate feasibility before committing full production.",
  },
  custom: {
    label: "Custom Project",
    icon: "🛠️",
    defaultMilestones: ["Kickoff & Plan", "Execution", "Wrap-up"],
    defaultScope: "Flexible engineering workspace defined by custom objectives and tasks.",
  },
};

export const TASK_STATUS_META: Record<
  ForgeTaskStatus,
  { label: string; badge: string }
> = {
  backlog: { label: "Backlog", badge: "bg-slate-800 text-slate-300 border-slate-700" },
  todo: { label: "To Do", badge: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  in_progress: { label: "In Progress", badge: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  blocked: { label: "Blocked", badge: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  done: { label: "Done", badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  cancelled: { label: "Cancelled", badge: "bg-zinc-800 text-zinc-400 border-zinc-700" },
};

export const PRIORITY_META: Record<
  ForgePriority,
  { label: string; badge: string }
> = {
  critical: { label: "Critical", badge: "bg-rose-500/20 text-rose-300 border-rose-500/40" },
  high: { label: "High", badge: "bg-orange-500/20 text-orange-300 border-orange-500/40" },
  medium: { label: "Medium", badge: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  low: { label: "Low", badge: "bg-slate-800 text-slate-300 border-slate-700" },
};

export const COMPONENT_CATEGORIES = [
  "Electronic components",
  "Microcontrollers",
  "Sensors",
  "Modules",
  "Connectors",
  "Passive components",
  "Mechanical parts",
  "3D printing materials",
  "Fasteners",
  "Tools and accessories",
];

export const CONTENT_WORKFLOW_STEPS: Array<{
  id: ForgeContentWorkflowStatus;
  label: string;
}> = [
  { id: "idea", label: "Idea" },
  { id: "angle", label: "Angle" },
  { id: "hook", label: "Hook" },
  { id: "script", label: "Script" },
  { id: "pre_production", label: "Pre-prod" },
  { id: "recording", label: "Recording" },
  { id: "editing", label: "Editing" },
  { id: "review", label: "Review" },
  { id: "ready_to_publish", label: "Ready" },
  { id: "published", label: "Published" },
];

export const CONTENT_FORMATS = [
  "YouTube Long Form",
  "YouTube Shorts",
  "Instagram Reels",
  "TikTok",
  "Carousel",
  "Image Post",
  "Tutorial",
  "Product Showcase",
  "Behind the Scenes",
];

export const GRAPH_RELATION_TYPES = [
  { id: "related_to", label: "Related to" },
  { id: "derived_from", label: "Derived from" },
  { id: "depends_on", label: "Depends on" },
  { id: "part_of", label: "Part of" },
  { id: "uses_component", label: "Uses component" },
  { id: "solves_problem", label: "Solves problem" },
  { id: "alternative_to", label: "Alternative to" },
  { id: "inspired_by", label: "Inspired by" },
  { id: "references", label: "References" },
  { id: "documents", label: "Documents" },
];

export function formatCurrencyIDR(amount: number | null | undefined, currency = "IDR"): string {
  const value = Number(amount || 0);
  if (currency === "IDR") {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}
