import { db, schema } from "@gooos/db";
import { sql, eq } from "drizzle-orm";
import { DEFAULT_DASHBOARD_WIDGETS } from "./types";
import { buildStarterSeedForWorkspace } from "./demo-data";

let tablesEnsuredPromise: Promise<void> | null = null;
const seededWorkspaces = new Set<string>();

export async function ensureForgeTables(): Promise<void> {
  if (!tablesEnsuredPromise) {
    tablesEnsuredPromise = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS forge_preferences (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            theme varchar(32) NOT NULL DEFAULT 'modern-dark',
            default_idea_view varchar(32) DEFAULT 'list',
            default_task_view varchar(32) DEFAULT 'list',
            ai_preferred_model varchar(64) DEFAULT 'goo-copilot-hybrid',
            local_ai_endpoint text DEFAULT 'http://localhost:11434',
            enable_local_ai boolean DEFAULT false,
            dashboard_widgets jsonb,
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_preferences_ws_user_idx ON forge_preferences(workspace_id, user_id);

          CREATE TABLE IF NOT EXISTS forge_audit_events (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            entity_type varchar(50) NOT NULL,
            entity_id text NOT NULL,
            action varchar(50) NOT NULL,
            summary text NOT NULL,
            reason text,
            before_data jsonb,
            after_data jsonb,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_audit_ws_idx ON forge_audit_events(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_notifications (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            type varchar(40) NOT NULL DEFAULT 'system',
            title varchar(255) NOT NULL,
            message text NOT NULL,
            entity_type varchar(50),
            entity_id text,
            is_read boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_notifications_ws_idx ON forge_notifications(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_ideas (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            title varchar(255) NOT NULL,
            description text,
            raw_input text,
            problem_statement text,
            proposed_solution text,
            category varchar(80),
            tags jsonb DEFAULT '[]'::jsonb,
            status varchar(32) NOT NULL DEFAULT 'inbox',
            priority varchar(24) NOT NULL DEFAULT 'medium',
            potential integer DEFAULT 3,
            feasibility integer DEFAULT 3,
            estimated_effort varchar(32) DEFAULT 'medium',
            features jsonb DEFAULT '[]'::jsonb,
            risks jsonb DEFAULT '[]'::jsonb,
            references_list jsonb DEFAULT '[]'::jsonb,
            attachments jsonb DEFAULT '[]'::jsonb,
            converted_project_id text,
            converted_at timestamptz,
            conversion_notes text,
            is_archived boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_ideas_ws_idx ON forge_ideas(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_idea_relationships (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            source_idea_id text NOT NULL,
            target_type varchar(40) NOT NULL DEFAULT 'idea',
            target_id text NOT NULL,
            relation_type varchar(40) NOT NULL DEFAULT 'related_to',
            notes text,
            created_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_idea_rel_ws_idx ON forge_idea_relationships(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_projects (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            code varchar(40),
            name varchar(255) NOT NULL,
            description text,
            objectives text,
            scope text,
            status varchar(32) NOT NULL DEFAULT 'planning',
            priority varchar(24) NOT NULL DEFAULT 'medium',
            template varchar(64) NOT NULL DEFAULT 'custom',
            original_idea_id text,
            next_action_task_id text,
            next_action_text text,
            progress integer NOT NULL DEFAULT 0,
            start_date timestamptz,
            target_date timestamptz,
            completion_date timestamptz,
            currency varchar(10) NOT NULL DEFAULT 'IDR',
            external_refs jsonb DEFAULT '[]'::jsonb,
            is_archived boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_projects_ws_idx ON forge_projects(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_project_milestones (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            project_id text NOT NULL,
            title varchar(255) NOT NULL,
            description text,
            status varchar(24) NOT NULL DEFAULT 'pending',
            due_date timestamptz,
            completed_at timestamptz,
            sort_order integer NOT NULL DEFAULT 0,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_milestones_proj_idx ON forge_project_milestones(project_id);

          CREATE TABLE IF NOT EXISTS forge_tasks (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            project_id text,
            milestone_id text,
            parent_task_id text,
            title varchar(255) NOT NULL,
            description text,
            status varchar(24) NOT NULL DEFAULT 'todo',
            priority varchar(24) NOT NULL DEFAULT 'medium',
            start_date timestamptz,
            due_date timestamptz,
            estimated_minutes integer,
            actual_minutes integer,
            is_next_action boolean NOT NULL DEFAULT false,
            dependencies jsonb DEFAULT '[]'::jsonb,
            checklist jsonb DEFAULT '[]'::jsonb,
            related_component_id text,
            related_document_id text,
            related_content_id text,
            notes text,
            completed_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_tasks_ws_idx ON forge_tasks(workspace_id);
          CREATE INDEX IF NOT EXISTS forge_tasks_proj_idx ON forge_tasks(project_id);

          CREATE TABLE IF NOT EXISTS forge_components (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            name varchar(255) NOT NULL,
            category varchar(80) NOT NULL DEFAULT 'electronic',
            manufacturer varchar(120),
            part_number varchar(120),
            description text,
            specifications jsonb DEFAULT '{}'::jsonb,
            datasheet_url text,
            reference_links jsonb DEFAULT '[]'::jsonb,
            unit varchar(32) NOT NULL DEFAULT 'pcs',
            estimated_price double precision NOT NULL DEFAULT 0,
            currency varchar(10) NOT NULL DEFAULT 'IDR',
            preferred_supplier varchar(255),
            stock_reference text,
            manual_stock_qty double precision,
            stock_source varchar(32) NOT NULL DEFAULT 'manual',
            stock_synced_at timestamptz,
            external_app varchar(40),
            external_id text,
            alternatives jsonb DEFAULT '[]'::jsonb,
            notes text,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_components_ws_idx ON forge_components(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_bom_items (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            project_id text NOT NULL,
            parent_bom_id text,
            component_id text,
            custom_name varchar(255),
            item_type varchar(24) NOT NULL DEFAULT 'component',
            unit varchar(32) NOT NULL DEFAULT 'pcs',
            required_qty double precision NOT NULL DEFAULT 1,
            allocated_qty double precision NOT NULL DEFAULT 0,
            actual_used_qty double precision NOT NULL DEFAULT 0,
            estimated_unit_price double precision NOT NULL DEFAULT 0,
            actual_unit_price double precision NOT NULL DEFAULT 0,
            currency varchar(10) NOT NULL DEFAULT 'IDR',
            substitution_component_id text,
            stock_status varchar(32) NOT NULL DEFAULT 'manual_estimate',
            notes text,
            sort_order integer NOT NULL DEFAULT 0,
            created_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_bom_ws_idx ON forge_bom_items(workspace_id);
          CREATE INDEX IF NOT EXISTS forge_bom_proj_idx ON forge_bom_items(project_id);
          ALTER TABLE forge_bom_items ADD COLUMN IF NOT EXISTS store_link text;
          ALTER TABLE forge_bom_items ADD COLUMN IF NOT EXISTS price_checked_date varchar(32);

          CREATE TABLE IF NOT EXISTS forge_experiments (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            project_id text,
            idea_id text,
            title varchar(255) NOT NULL,
            hypothesis text,
            setup_notes text,
            variables jsonb DEFAULT '[]'::jsonb,
            expected_outcome text,
            actual_outcome text,
            status varchar(24) NOT NULL DEFAULT 'planned',
            metrics jsonb DEFAULT '{}'::jsonb,
            attachments jsonb DEFAULT '[]'::jsonb,
            conducted_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_experiments_ws_idx ON forge_experiments(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_knowledge_docs (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            project_id text,
            scope varchar(24) NOT NULL DEFAULT 'project',
            doc_type varchar(32) NOT NULL DEFAULT 'markdown',
            title varchar(255) NOT NULL,
            summary text,
            content text NOT NULL DEFAULT '',
            tags jsonb DEFAULT '[]'::jsonb,
            external_url text,
            file_refs jsonb DEFAULT '[]'::jsonb,
            status varchar(24) NOT NULL DEFAULT 'draft',
            version integer NOT NULL DEFAULT 1,
            change_reason text,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_knowledge_ws_idx ON forge_knowledge_docs(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_knowledge_versions (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            document_id text NOT NULL,
            version integer NOT NULL,
            title varchar(255) NOT NULL,
            content text NOT NULL,
            status varchar(24) NOT NULL,
            change_reason text,
            changed_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_knowledge_ver_doc_idx ON forge_knowledge_versions(document_id);

          CREATE TABLE IF NOT EXISTS forge_graph_nodes (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            node_type varchar(32) NOT NULL DEFAULT 'free_node',
            entity_id text,
            label varchar(255) NOT NULL,
            summary text,
            group_name varchar(80),
            color varchar(24),
            pos_x double precision NOT NULL DEFAULT 240,
            pos_y double precision NOT NULL DEFAULT 180,
            metadata jsonb DEFAULT '{}'::jsonb,
            created_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_graph_nodes_ws_idx ON forge_graph_nodes(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_graph_edges (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            source_node_id text NOT NULL,
            target_node_id text NOT NULL,
            relation_type varchar(40) NOT NULL DEFAULT 'related_to',
            label varchar(120),
            is_directional boolean NOT NULL DEFAULT true,
            created_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_graph_edges_ws_idx ON forge_graph_edges(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_content_pieces (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            owner_id text NOT NULL,
            created_by text NOT NULL,
            updated_by text NOT NULL,
            project_id text,
            title varchar(255) NOT NULL,
            objective text,
            target_audience text,
            angle text,
            hook text,
            script text,
            shot_list jsonb DEFAULT '[]'::jsonb,
            storyboard jsonb DEFAULT '[]'::jsonb,
            checklist jsonb DEFAULT '[]'::jsonb,
            platform varchar(48) NOT NULL DEFAULT 'youtube',
            format varchar(48) NOT NULL DEFAULT 'youtube_long',
            platform_variants jsonb DEFAULT '[]'::jsonb,
            status varchar(32) NOT NULL DEFAULT 'idea',
            publish_date timestamptz,
            publish_notes text,
            related_task_ids jsonb DEFAULT '[]'::jsonb,
            assets jsonb DEFAULT '[]'::jsonb,
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_content_ws_idx ON forge_content_pieces(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_content_snapshots (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            content_id text NOT NULL,
            platform varchar(48) NOT NULL,
            snapshot_date timestamptz NOT NULL DEFAULT now(),
            views integer NOT NULL DEFAULT 0,
            likes integer NOT NULL DEFAULT 0,
            comments integer NOT NULL DEFAULT 0,
            shares integer NOT NULL DEFAULT 0,
            saves integer NOT NULL DEFAULT 0,
            engagement_rate double precision NOT NULL DEFAULT 0,
            notes text,
            created_by text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_content_snap_cid_idx ON forge_content_snapshots(content_id);

          CREATE TABLE IF NOT EXISTS forge_ai_proposals (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            context_type varchar(40) NOT NULL DEFAULT 'global',
            context_id text,
            capability varchar(48) NOT NULL DEFAULT 'idea_assistant',
            prompt text NOT NULL,
            title varchar(255) NOT NULL,
            rationale text NOT NULL,
            assumptions jsonb DEFAULT '[]'::jsonb,
            sources jsonb DEFAULT '[]'::jsonb,
            proposed_action varchar(64) NOT NULL,
            before_data jsonb,
            payload jsonb NOT NULL,
            status varchar(24) NOT NULL DEFAULT 'pending',
            reviewed_by text,
            reviewed_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_ai_prop_ws_idx ON forge_ai_proposals(workspace_id);

          CREATE TABLE IF NOT EXISTS forge_ai_suggestions (
            id text PRIMARY KEY,
            workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            context_type varchar(40) NOT NULL,
            context_id text,
            title varchar(255) NOT NULL,
            reason text NOT NULL,
            suggested_action text NOT NULL,
            priority integer NOT NULL DEFAULT 1,
            status varchar(24) NOT NULL DEFAULT 'active',
            snoozed_until timestamptz,
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS forge_ai_sug_ws_idx ON forge_ai_suggestions(workspace_id);
        `);
      } catch (err) {
        tablesEnsuredPromise = null;
        console.warn("[ensureForgeTables] Schema initialization error:", err);
      }
    })();
  }
  await tablesEnsuredPromise;
}

export async function ensureForgeWorkspaceSeeded(
  workspaceId: string,
  userId: string
): Promise<void> {
  await ensureForgeTables();
  if (seededWorkspaces.has(workspaceId)) return;

  try {
    const existingIdeas = await db
      .select({ id: schema.forgeIdeas.id })
      .from(schema.forgeIdeas)
      .where(eq(schema.forgeIdeas.workspaceId, workspaceId))
      .limit(1);

    const existingProjects = await db
      .select({ id: schema.forgeProjects.id })
      .from(schema.forgeProjects)
      .where(eq(schema.forgeProjects.workspaceId, workspaceId))
      .limit(1);

    if (existingIdeas.length > 0 || existingProjects.length > 0) {
      seededWorkspaces.add(workspaceId);
      return;
    }

    const seed = buildStarterSeedForWorkspace(workspaceId, userId);

    await db.insert(schema.forgePreferences).values({
      workspaceId,
      userId,
      theme: "modern-dark",
      defaultIdeaView: "list",
      defaultTaskView: "list",
      aiPreferredModel: "goo-copilot-hybrid",
      localAiEndpoint: "http://localhost:11434",
      enableLocalAi: false,
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
    });

    if (seed.ideas.length > 0) await db.insert(schema.forgeIdeas).values(seed.ideas);
    if (seed.ideaRelationships.length > 0)
      await db.insert(schema.forgeIdeaRelationships).values(seed.ideaRelationships);
    if (seed.projects.length > 0) await db.insert(schema.forgeProjects).values(seed.projects);
    if (seed.milestones.length > 0)
      await db.insert(schema.forgeProjectMilestones).values(seed.milestones);
    if (seed.components.length > 0)
      await db.insert(schema.forgeComponents).values(seed.components);
    if (seed.bomItems.length > 0) await db.insert(schema.forgeBomItems).values(seed.bomItems);
    if (seed.tasks.length > 0) await db.insert(schema.forgeTasks).values(seed.tasks);
    if (seed.experiments.length > 0)
      await db.insert(schema.forgeExperiments).values(seed.experiments);
    if (seed.knowledgeDocs.length > 0)
      await db.insert(schema.forgeKnowledgeDocs).values(seed.knowledgeDocs);
    if (seed.knowledgeVersions.length > 0)
      await db.insert(schema.forgeKnowledgeVersions).values(seed.knowledgeVersions);
    if (seed.graphNodes.length > 0)
      await db.insert(schema.forgeGraphNodes).values(seed.graphNodes);
    if (seed.graphEdges.length > 0)
      await db.insert(schema.forgeGraphEdges).values(seed.graphEdges);
    if (seed.contentPieces.length > 0)
      await db.insert(schema.forgeContentPieces).values(seed.contentPieces);
    if (seed.contentSnapshots.length > 0)
      await db.insert(schema.forgeContentSnapshots).values(seed.contentSnapshots);
    if (seed.aiProposals.length > 0)
      await db.insert(schema.forgeAiProposals).values(seed.aiProposals);
    if (seed.aiSuggestions.length > 0)
      await db.insert(schema.forgeAiSuggestions).values(seed.aiSuggestions);
    if (seed.notifications.length > 0)
      await db.insert(schema.forgeNotifications).values(seed.notifications);
    if (seed.auditEvents.length > 0)
      await db.insert(schema.forgeAuditEvents).values(seed.auditEvents);

    seededWorkspaces.add(workspaceId);
  } catch (err) {
    console.warn("[ensureForgeWorkspaceSeeded] Could not seed workspace:", err);
  }
}
