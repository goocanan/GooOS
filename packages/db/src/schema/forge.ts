import {
  pgTable,
  text,
  varchar,
  timestamp,
  boolean,
  integer,
  doublePrecision,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { workspaces } from "./index";

// ──────────────────────────────────────────────────────────────────────────────
// GOOFORGE — Engineering Ideas & Project Intelligence Workspace Schema
// ──────────────────────────────────────────────────────────────────────────────

export const forgePreferences = pgTable(
  "forge_preferences",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    theme: varchar("theme", { length: 32 }).default("modern-dark").notNull(),
    defaultIdeaView: varchar("default_idea_view", { length: 32 }).default("list"),
    defaultTaskView: varchar("default_task_view", { length: 32 }).default("list"),
    aiPreferredModel: varchar("ai_preferred_model", { length: 64 }).default("goo-copilot-hybrid"),
    localAiEndpoint: text("local_ai_endpoint").default("http://localhost:11434"),
    enableLocalAi: boolean("enable_local_ai").default(false),
    dashboardWidgets: jsonb("dashboard_widgets").$type<
      Array<{
        id: string;
        label: string;
        visible: boolean;
        size: "sm" | "md" | "lg";
        order: number;
      }>
    >(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_preferences_ws_user_idx").on(table.workspaceId, table.userId),
  ],
);

export const forgeAuditEvents = pgTable(
  "forge_audit_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    entityId: text("entity_id").notNull(),
    action: varchar("action", { length: 50 }).notNull(),
    summary: text("summary").notNull(),
    reason: text("reason"),
    beforeData: jsonb("before_data"),
    afterData: jsonb("after_data"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_audit_ws_idx").on(table.workspaceId),
    index("forge_audit_entity_idx").on(table.entityType, table.entityId),
  ],
);

export const forgeNotifications = pgTable(
  "forge_notifications",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    type: varchar("type", { length: 40 }).default("system").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    message: text("message").notNull(),
    entityType: varchar("entity_type", { length: 50 }),
    entityId: text("entity_id"),
    isRead: boolean("is_read").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_notifications_ws_idx").on(table.workspaceId),
  ],
);

// ─── IDEAS ───────────────────────────────────────────────────────────────────

export const forgeIdeas = pgTable(
  "forge_ideas",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    rawInput: text("raw_input"),
    problemStatement: text("problem_statement"),
    proposedSolution: text("proposed_solution"),
    category: varchar("category", { length: 80 }),
    tags: jsonb("tags").$type<string[]>().default([]),
    status: varchar("status", { length: 32 }).default("inbox").notNull(), // inbox|reviewing|developing|ready|converted|on_hold|archived|rejected
    priority: varchar("priority", { length: 24 }).default("medium").notNull(), // critical|high|medium|low
    potential: integer("potential").default(3), // 1-5
    feasibility: integer("feasibility").default(3), // 1-5
    estimatedEffort: varchar("estimated_effort", { length: 32 }).default("medium"), // xs|s|m|l|xl
    features: jsonb("features").$type<string[]>().default([]),
    risks: jsonb("risks").$type<string[]>().default([]),
    referencesList: jsonb("references_list")
      .$type<Array<{ title: string; url: string; note?: string }>>()
      .default([]),
    attachments: jsonb("attachments")
      .$type<Array<{ name: string; url: string; mimeType?: string }>>()
      .default([]),
    convertedProjectId: text("converted_project_id"),
    convertedAt: timestamp("converted_at", { withTimezone: true }),
    conversionNotes: text("conversion_notes"),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_ideas_ws_idx").on(table.workspaceId),
    index("forge_ideas_status_idx").on(table.status),
  ],
);

export const forgeIdeaRelationships = pgTable(
  "forge_idea_relationships",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceIdeaId: text("source_idea_id").notNull(),
    targetType: varchar("target_type", { length: 40 }).default("idea").notNull(),
    targetId: text("target_id").notNull(),
    relationType: varchar("relation_type", { length: 40 }).default("related_to").notNull(), // related_to|derived_from|alternative_to|inspired_by|solves_problem|part_of|depends_on
    notes: text("notes"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_idea_rel_ws_idx").on(table.workspaceId),
    index("forge_idea_rel_src_idx").on(table.sourceIdeaId),
  ],
);

// ─── PROJECTS & MILESTONES ───────────────────────────────────────────────────

export const forgeProjects = pgTable(
  "forge_projects",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    code: varchar("code", { length: 40 }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    objectives: text("objectives"),
    scope: text("scope"),
    status: varchar("status", { length: 32 }).default("planning").notNull(), // draft|planning|active|on_hold|completed|archived
    priority: varchar("priority", { length: 24 }).default("medium").notNull(), // critical|high|medium|low
    template: varchar("template", { length: 64 }).default("custom").notNull(),
    originalIdeaId: text("original_idea_id"),
    nextActionTaskId: text("next_action_task_id"),
    nextActionText: text("next_action_text"),
    progress: integer("progress").default(0).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }),
    targetDate: timestamp("target_date", { withTimezone: true }),
    completionDate: timestamp("completion_date", { withTimezone: true }),
    currency: varchar("currency", { length: 10 }).default("IDR").notNull(),
    externalRefs: jsonb("external_refs")
      .$type<Array<{ app: string; entityType: string; externalId: string; label: string }>>()
      .default([]),
    isArchived: boolean("is_archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_projects_ws_idx").on(table.workspaceId),
    index("forge_projects_status_idx").on(table.status),
  ],
);

export const forgeProjectMilestones = pgTable(
  "forge_project_milestones",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 24 }).default("pending").notNull(), // pending|in_progress|completed
    dueDate: timestamp("due_date", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_milestones_proj_idx").on(table.projectId),
  ],
);

// ─── TASKS ───────────────────────────────────────────────────────────────────

export const forgeTasks = pgTable(
  "forge_tasks",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    projectId: text("project_id"),
    milestoneId: text("milestone_id"),
    parentTaskId: text("parent_task_id"),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 24 }).default("todo").notNull(), // backlog|todo|in_progress|blocked|done|cancelled
    priority: varchar("priority", { length: 24 }).default("medium").notNull(), // critical|high|medium|low
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    estimatedMinutes: integer("estimated_minutes"),
    actualMinutes: integer("actual_minutes"),
    isNextAction: boolean("is_next_action").default(false).notNull(),
    dependencies: jsonb("dependencies")
      .$type<Array<{ taskId: string; type: "finish_to_start" | "depends_on" | "blocks" }>>()
      .default([]),
    checklist: jsonb("checklist")
      .$type<Array<{ id: string; text: string; done: boolean }>>()
      .default([]),
    relatedComponentId: text("related_component_id"),
    relatedDocumentId: text("related_document_id"),
    relatedContentId: text("related_content_id"),
    notes: text("notes"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_tasks_ws_idx").on(table.workspaceId),
    index("forge_tasks_proj_idx").on(table.projectId),
    index("forge_tasks_status_idx").on(table.status),
  ],
);

// ─── ENGINEERING: COMPONENTS & BOM ───────────────────────────────────────────

export const forgeComponents = pgTable(
  "forge_components",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 80 }).default("electronic").notNull(),
    manufacturer: varchar("manufacturer", { length: 120 }),
    partNumber: varchar("part_number", { length: 120 }),
    description: text("description"),
    specifications: jsonb("specifications").$type<Record<string, string>>().default({}),
    datasheetUrl: text("datasheet_url"),
    referenceLinks: jsonb("reference_links").$type<string[]>().default([]),
    unit: varchar("unit", { length: 32 }).default("pcs").notNull(),
    estimatedPrice: doublePrecision("estimated_price").default(0).notNull(),
    currency: varchar("currency", { length: 10 }).default("IDR").notNull(),
    preferredSupplier: varchar("preferred_supplier", { length: 255 }),
    stockReference: text("stock_reference"),
    manualStockQty: doublePrecision("manual_stock_qty"),
    stockSource: varchar("stock_source", { length: 32 }).default("manual").notNull(), // manual|gooflow
    stockSyncedAt: timestamp("stock_synced_at", { withTimezone: true }),
    externalApp: varchar("external_app", { length: 40 }),
    externalId: text("external_id"),
    alternatives: jsonb("alternatives").$type<string[]>().default([]),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_components_ws_idx").on(table.workspaceId),
    index("forge_components_cat_idx").on(table.category),
  ],
);

export const forgeBomItems = pgTable(
  "forge_bom_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").notNull(),
    parentBomId: text("parent_bom_id"),
    componentId: text("component_id"),
    customName: varchar("custom_name", { length: 255 }),
    itemType: varchar("item_type", { length: 24 }).default("component").notNull(), // assembly|subassembly|component
    unit: varchar("unit", { length: 32 }).default("pcs").notNull(),
    requiredQty: doublePrecision("required_qty").default(1).notNull(),
    allocatedQty: doublePrecision("allocated_qty").default(0).notNull(),
    actualUsedQty: doublePrecision("actual_used_qty").default(0).notNull(),
    estimatedUnitPrice: doublePrecision("estimated_unit_price").default(0).notNull(),
    actualUnitPrice: doublePrecision("actual_unit_price").default(0).notNull(),
    currency: varchar("currency", { length: 10 }).default("IDR").notNull(),
    substitutionComponentId: text("substitution_component_id"),
    stockStatus: varchar("stock_status", { length: 32 }).default("manual_estimate").notNull(), // gooflow_synced|manual_estimate|to_buy
    storeLink: text("store_link"),
    priceCheckedDate: varchar("price_checked_date", { length: 32 }),
    notes: text("notes"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_bom_ws_idx").on(table.workspaceId),
    index("forge_bom_proj_idx").on(table.projectId),
  ],
);

// ─── EXPERIMENTS ─────────────────────────────────────────────────────────────

export const forgeExperiments = pgTable(
  "forge_experiments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    projectId: text("project_id"),
    ideaId: text("idea_id"),
    title: varchar("title", { length: 255 }).notNull(),
    hypothesis: text("hypothesis"),
    setupNotes: text("setup_notes"),
    variables: jsonb("variables")
      .$type<Array<{ key: string; value: string; unit?: string }>>()
      .default([]),
    expectedOutcome: text("expected_outcome"),
    actualOutcome: text("actual_outcome"),
    status: varchar("status", { length: 24 }).default("planned").notNull(), // planned|running|passed|failed|inconclusive
    metrics: jsonb("metrics").$type<Record<string, string | number>>().default({}),
    attachments: jsonb("attachments").$type<Array<{ name: string; url: string }>>().default([]),
    conductedAt: timestamp("conducted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_experiments_ws_idx").on(table.workspaceId),
    index("forge_experiments_proj_idx").on(table.projectId),
  ],
);

// ─── KNOWLEDGE LIBRARY & REVISIONS ───────────────────────────────────────────

export const forgeKnowledgeDocs = pgTable(
  "forge_knowledge_docs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    projectId: text("project_id"),
    scope: varchar("scope", { length: 24 }).default("project").notNull(), // project|reusable|reference
    docType: varchar("doc_type", { length: 32 }).default("markdown").notNull(), // markdown|note|datasheet|wiring|cad_ref|stl_ref|research|link
    title: varchar("title", { length: 255 }).notNull(),
    summary: text("summary"),
    content: text("content").default("").notNull(),
    tags: jsonb("tags").$type<string[]>().default([]),
    externalUrl: text("external_url"),
    fileRefs: jsonb("file_refs").$type<Array<{ name: string; ref: string; type?: string }>>().default([]),
    status: varchar("status", { length: 24 }).default("draft").notNull(), // draft|verified|deprecated
    version: integer("version").default(1).notNull(),
    changeReason: text("change_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_knowledge_ws_idx").on(table.workspaceId),
    index("forge_knowledge_proj_idx").on(table.projectId),
  ],
);

export const forgeKnowledgeVersions = pgTable(
  "forge_knowledge_versions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    documentId: text("document_id").notNull(),
    version: integer("version").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    status: varchar("status", { length: 24 }).notNull(),
    changeReason: text("change_reason"),
    changedBy: text("changed_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_knowledge_ver_doc_idx").on(table.documentId),
  ],
);

// ─── MIND MAP & KNOWLEDGE GRAPH ──────────────────────────────────────────────

export const forgeGraphNodes = pgTable(
  "forge_graph_nodes",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    nodeType: varchar("node_type", { length: 32 }).default("free_node").notNull(), // idea|project|task|component|document|experiment|research|content|reference|free_node
    entityId: text("entity_id"),
    label: varchar("label", { length: 255 }).notNull(),
    summary: text("summary"),
    groupName: varchar("group_name", { length: 80 }),
    color: varchar("color", { length: 24 }),
    posX: doublePrecision("pos_x").default(240).notNull(),
    posY: doublePrecision("pos_y").default(180).notNull(),
    metadata: jsonb("metadata").$type<Record<string, any>>().default({}),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_graph_nodes_ws_idx").on(table.workspaceId),
  ],
);

export const forgeGraphEdges = pgTable(
  "forge_graph_edges",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceNodeId: text("source_node_id").notNull(),
    targetNodeId: text("target_node_id").notNull(),
    relationType: varchar("relation_type", { length: 40 }).default("related_to").notNull(),
    label: varchar("label", { length: 120 }),
    isDirectional: boolean("is_directional").default(true).notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_graph_edges_ws_idx").on(table.workspaceId),
  ],
);

// ─── CONTENT PRODUCTION HUB ──────────────────────────────────────────────────

export const forgeContentPieces = pgTable(
  "forge_content_pieces",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    projectId: text("project_id"),
    title: varchar("title", { length: 255 }).notNull(),
    objective: text("objective"),
    targetAudience: text("target_audience"),
    angle: text("angle"),
    hook: text("hook"),
    script: text("script"),
    shotList: jsonb("shot_list")
      .$type<Array<{ id: string; scene: string; visual: string; audio?: string; durationSec?: number; done?: boolean }>>()
      .default([]),
    storyboard: jsonb("storyboard")
      .$type<Array<{ id: string; frame: number; title: string; notes: string }>>()
      .default([]),
    checklist: jsonb("checklist")
      .$type<Array<{ id: string; label: string; done: boolean }>>()
      .default([]),
    platform: varchar("platform", { length: 48 }).default("youtube").notNull(),
    format: varchar("format", { length: 48 }).default("youtube_long").notNull(),
    platformVariants: jsonb("platform_variants")
      .$type<Array<{ platform: string; format: string; title: string; hook?: string; status: string }>>()
      .default([]),
    status: varchar("status", { length: 32 }).default("idea").notNull(), // idea|angle|hook|script|pre_production|recording|editing|review|ready_to_publish|published
    publishDate: timestamp("publish_date", { withTimezone: true }),
    publishNotes: text("publish_notes"),
    relatedTaskIds: jsonb("related_task_ids").$type<string[]>().default([]),
    assets: jsonb("assets").$type<Array<{ name: string; url: string; source?: string }>>().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_content_ws_idx").on(table.workspaceId),
    index("forge_content_proj_idx").on(table.projectId),
  ],
);

export const forgeContentSnapshots = pgTable(
  "forge_content_snapshots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    contentId: text("content_id").notNull(),
    platform: varchar("platform", { length: 48 }).notNull(),
    snapshotDate: timestamp("snapshot_date", { withTimezone: true }).defaultNow().notNull(),
    views: integer("views").default(0).notNull(),
    likes: integer("likes").default(0).notNull(),
    comments: integer("comments").default(0).notNull(),
    shares: integer("shares").default(0).notNull(),
    saves: integer("saves").default(0).notNull(),
    engagementRate: doublePrecision("engagement_rate").default(0).notNull(),
    notes: text("notes"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_content_snap_cid_idx").on(table.contentId),
  ],
);

// ─── AI COPILOT PROPOSALS & SUGGESTIONS ──────────────────────────────────────

export const forgeAiProposals = pgTable(
  "forge_ai_proposals",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    contextType: varchar("context_type", { length: 40 }).default("global").notNull(), // idea|project|task|bom|component|knowledge|content|graph|global
    contextId: text("context_id"),
    capability: varchar("capability", { length: 48 }).default("idea_assistant").notNull(),
    prompt: text("prompt").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    rationale: text("rationale").notNull(),
    assumptions: jsonb("assumptions").$type<string[]>().default([]),
    sources: jsonb("sources")
      .$type<
        Array<{
          title: string;
          url?: string;
          retrievedAt?: string;
          kind?: "fact" | "estimate" | "internal";
          keyFinding?: string;
        }>
      >()
      .default([]),
    proposedAction: varchar("proposed_action", { length: 64 }).notNull(), // create_tasks|create_bom_items|update_idea|create_knowledge_doc|create_content_brief|create_experiment|suggest_graph_links|advisory_only
    beforeData: jsonb("before_data"),
    payload: jsonb("payload").$type<Record<string, any>>().notNull(),
    status: varchar("status", { length: 24 }).default("pending").notNull(), // pending|approved|rejected|applied
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_ai_prop_ws_idx").on(table.workspaceId),
    index("forge_ai_prop_status_idx").on(table.status),
  ],
);

export const forgeAiSuggestions = pgTable(
  "forge_ai_suggestions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    contextType: varchar("context_type", { length: 40 }).notNull(),
    contextId: text("context_id"),
    title: varchar("title", { length: 255 }).notNull(),
    reason: text("reason").notNull(),
    suggestedAction: text("suggested_action").notNull(),
    priority: integer("priority").default(1).notNull(),
    status: varchar("status", { length: 24 }).default("active").notNull(), // active|dismissed|snoozed|applied
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("forge_ai_sug_ws_idx").on(table.workspaceId),
  ],
);
