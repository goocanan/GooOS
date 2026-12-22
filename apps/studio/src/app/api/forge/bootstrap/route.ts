import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { DEFAULT_DASHBOARD_WIDGETS } from "@/lib/forge/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({
        success: true,
        authenticated: false,
        data: null,
      });
    }

    if (ctx.isDemo) {
      const seed = buildStarterSeedForWorkspace("ws_demo", "demo_user");
      return NextResponse.json({
        success: true,
        authenticated: true,
        isDemo: true,
        data: {
          preferences: {
            theme: "modern-dark",
            defaultIdeaView: "list",
            defaultTaskView: "list",
            aiPreferredModel: "goo-copilot-hybrid",
            localAiEndpoint: "http://localhost:11434",
            enableLocalAi: false,
            dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
          },
          ideas: seed.ideas,
          ideaRelationships: seed.ideaRelationships,
          projects: seed.projects,
          milestones: seed.milestones,
          tasks: seed.tasks,
          components: seed.components,
          bomItems: seed.bomItems,
          experiments: seed.experiments,
          knowledgeDocs: seed.knowledgeDocs,
          knowledgeVersions: seed.knowledgeVersions,
          graphNodes: seed.graphNodes,
          graphEdges: seed.graphEdges,
          contentPieces: seed.contentPieces,
          contentSnapshots: seed.contentSnapshots,
          aiProposals: seed.aiProposals,
          aiSuggestions: seed.aiSuggestions,
          notifications: seed.notifications,
          auditEvents: seed.auditEvents,
        },
      });
    }

    const wsId = ctx.workspaceId;

    const [
      prefs,
      ideas,
      ideaRelationships,
      projects,
      milestones,
      tasks,
      components,
      bomItems,
      experiments,
      knowledgeDocs,
      knowledgeVersions,
      graphNodes,
      graphEdges,
      contentPieces,
      contentSnapshots,
      aiProposals,
      aiSuggestions,
      notifications,
      auditEvents,
    ] = await Promise.all([
      db.select().from(schema.forgePreferences).where(eq(schema.forgePreferences.workspaceId, wsId)).limit(1),
      db.select().from(schema.forgeIdeas).where(eq(schema.forgeIdeas.workspaceId, wsId)).orderBy(desc(schema.forgeIdeas.updatedAt)),
      db.select().from(schema.forgeIdeaRelationships).where(eq(schema.forgeIdeaRelationships.workspaceId, wsId)),
      db.select().from(schema.forgeProjects).where(eq(schema.forgeProjects.workspaceId, wsId)).orderBy(desc(schema.forgeProjects.updatedAt)),
      db.select().from(schema.forgeProjectMilestones).where(eq(schema.forgeProjectMilestones.workspaceId, wsId)),
      db.select().from(schema.forgeTasks).where(eq(schema.forgeTasks.workspaceId, wsId)).orderBy(desc(schema.forgeTasks.updatedAt)),
      db.select().from(schema.forgeComponents).where(eq(schema.forgeComponents.workspaceId, wsId)).orderBy(desc(schema.forgeComponents.updatedAt)),
      db.select().from(schema.forgeBomItems).where(eq(schema.forgeBomItems.workspaceId, wsId)),
      db.select().from(schema.forgeExperiments).where(eq(schema.forgeExperiments.workspaceId, wsId)).orderBy(desc(schema.forgeExperiments.updatedAt)),
      db.select().from(schema.forgeKnowledgeDocs).where(eq(schema.forgeKnowledgeDocs.workspaceId, wsId)).orderBy(desc(schema.forgeKnowledgeDocs.updatedAt)),
      db.select().from(schema.forgeKnowledgeVersions).where(eq(schema.forgeKnowledgeVersions.workspaceId, wsId)).orderBy(desc(schema.forgeKnowledgeVersions.version)),
      db.select().from(schema.forgeGraphNodes).where(eq(schema.forgeGraphNodes.workspaceId, wsId)),
      db.select().from(schema.forgeGraphEdges).where(eq(schema.forgeGraphEdges.workspaceId, wsId)),
      db.select().from(schema.forgeContentPieces).where(eq(schema.forgeContentPieces.workspaceId, wsId)).orderBy(desc(schema.forgeContentPieces.updatedAt)),
      db.select().from(schema.forgeContentSnapshots).where(eq(schema.forgeContentSnapshots.workspaceId, wsId)).orderBy(desc(schema.forgeContentSnapshots.snapshotDate)),
      db.select().from(schema.forgeAiProposals).where(eq(schema.forgeAiProposals.workspaceId, wsId)).orderBy(desc(schema.forgeAiProposals.createdAt)),
      db.select().from(schema.forgeAiSuggestions).where(eq(schema.forgeAiSuggestions.workspaceId, wsId)).orderBy(schema.forgeAiSuggestions.priority),
      db.select().from(schema.forgeNotifications).where(eq(schema.forgeNotifications.workspaceId, wsId)).orderBy(desc(schema.forgeNotifications.createdAt)).limit(30),
      db.select().from(schema.forgeAuditEvents).where(eq(schema.forgeAuditEvents.workspaceId, wsId)).orderBy(desc(schema.forgeAuditEvents.createdAt)).limit(50),
    ]);

    return NextResponse.json({
      success: true,
      authenticated: true,
      isDemo: false,
      data: {
        preferences: prefs[0] || {
          theme: "modern-dark",
          defaultIdeaView: "list",
          defaultTaskView: "list",
          aiPreferredModel: "goo-copilot-hybrid",
          localAiEndpoint: "http://localhost:11434",
          enableLocalAi: false,
          dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
        },
        ideas,
        ideaRelationships,
        projects,
        milestones,
        tasks,
        components,
        bomItems,
        experiments,
        knowledgeDocs,
        knowledgeVersions,
        graphNodes,
        graphEdges,
        contentPieces,
        contentSnapshots,
        aiProposals,
        aiSuggestions,
        notifications,
        auditEvents,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load GooForge workspace" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    if (body.action === "mark_all_notifications_read") {
      await db
        .update(schema.forgeNotifications)
        .set({ isRead: true })
        .where(eq(schema.forgeNotifications.workspaceId, ctx.workspaceId));
      return NextResponse.json({ success: true });
    }
    if (body.action === "mark_notification_read" && body.notificationId) {
      await db
        .update(schema.forgeNotifications)
        .set({ isRead: true })
        .where(eq(schema.forgeNotifications.id, body.notificationId));
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
