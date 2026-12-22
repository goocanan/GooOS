import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { DEFAULT_DASHBOARD_WIDGETS } from "@/lib/forge/types";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(schema.forgePreferences)
      .where(eq(schema.forgePreferences.workspaceId, ctx.workspaceId))
      .limit(1);

    const payload = {
      theme: body.theme ?? existing?.theme ?? "modern-dark",
      defaultIdeaView: body.defaultIdeaView ?? existing?.defaultIdeaView ?? "list",
      defaultTaskView: body.defaultTaskView ?? existing?.defaultTaskView ?? "list",
      aiPreferredModel: body.aiPreferredModel ?? existing?.aiPreferredModel ?? "goo-copilot-hybrid",
      localAiEndpoint: body.localAiEndpoint ?? existing?.localAiEndpoint ?? "http://localhost:11434",
      enableLocalAi:
        body.enableLocalAi !== undefined ? Boolean(body.enableLocalAi) : (existing?.enableLocalAi ?? false),
      dashboardWidgets: Array.isArray(body.dashboardWidgets)
        ? body.dashboardWidgets
        : (existing?.dashboardWidgets ?? DEFAULT_DASHBOARD_WIDGETS),
      updatedAt: new Date(),
    };

    if (existing) {
      const [updated] = await db
        .update(schema.forgePreferences)
        .set(payload)
        .where(eq(schema.forgePreferences.id, existing.id))
        .returning();
      return NextResponse.json({ success: true, data: updated });
    }

    const [created] = await db
      .insert(schema.forgePreferences)
      .values({
        id: `pref_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        ...payload,
      })
      .returning();

    return NextResponse.json({ success: true, data: created });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (ctx.isDemo) {
      return NextResponse.json({
        success: true,
        backup: { exportedAt: new Date().toISOString(), workspace: "demo" },
      });
    }

    const wsId = ctx.workspaceId;
    const [
      ideas,
      projects,
      milestones,
      tasks,
      components,
      bomItems,
      experiments,
      knowledgeDocs,
      graphNodes,
      graphEdges,
      contentPieces,
    ] = await Promise.all([
      db.select().from(schema.forgeIdeas).where(eq(schema.forgeIdeas.workspaceId, wsId)),
      db.select().from(schema.forgeProjects).where(eq(schema.forgeProjects.workspaceId, wsId)),
      db.select().from(schema.forgeProjectMilestones).where(eq(schema.forgeProjectMilestones.workspaceId, wsId)),
      db.select().from(schema.forgeTasks).where(eq(schema.forgeTasks.workspaceId, wsId)),
      db.select().from(schema.forgeComponents).where(eq(schema.forgeComponents.workspaceId, wsId)),
      db.select().from(schema.forgeBomItems).where(eq(schema.forgeBomItems.workspaceId, wsId)),
      db.select().from(schema.forgeExperiments).where(eq(schema.forgeExperiments.workspaceId, wsId)),
      db.select().from(schema.forgeKnowledgeDocs).where(eq(schema.forgeKnowledgeDocs.workspaceId, wsId)),
      db.select().from(schema.forgeGraphNodes).where(eq(schema.forgeGraphNodes.workspaceId, wsId)),
      db.select().from(schema.forgeGraphEdges).where(eq(schema.forgeGraphEdges.workspaceId, wsId)),
      db.select().from(schema.forgeContentPieces).where(eq(schema.forgeContentPieces.workspaceId, wsId)),
    ]);

    return NextResponse.json({
      success: true,
      backup: {
        schemaVersion: "gooforge-v1",
        exportedAt: new Date().toISOString(),
        workspaceId: wsId,
        counts: {
          ideas: ideas.length,
          projects: projects.length,
          tasks: tasks.length,
          components: components.length,
          bomItems: bomItems.length,
          experiments: experiments.length,
          knowledgeDocs: knowledgeDocs.length,
          contentPieces: contentPieces.length,
        },
        payload: {
          ideas,
          projects,
          milestones,
          tasks,
          components,
          bomItems,
          experiments,
          knowledgeDocs,
          graphNodes,
          graphEdges,
          contentPieces,
        },
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    if (body.action === "restore_backup" && body.backup?.payload) {
      const p = body.backup.payload;
      let restoredCount = 0;

      if (Array.isArray(p.ideas)) {
        for (const row of p.ideas) {
          await db
            .insert(schema.forgeIdeas)
            .values({
              ...row,
              workspaceId: ctx.workspaceId,
              createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
              updatedAt: new Date(),
              convertedAt: row.convertedAt ? new Date(row.convertedAt) : null,
            })
            .onConflictDoNothing();
          restoredCount++;
        }
      }
      if (Array.isArray(p.projects)) {
        for (const row of p.projects) {
          await db
            .insert(schema.forgeProjects)
            .values({
              ...row,
              workspaceId: ctx.workspaceId,
              createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
              updatedAt: new Date(),
              startDate: row.startDate ? new Date(row.startDate) : null,
              targetDate: row.targetDate ? new Date(row.targetDate) : null,
              completionDate: row.completionDate ? new Date(row.completionDate) : null,
            })
            .onConflictDoNothing();
          restoredCount++;
        }
      }

      await recordForgeAudit({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entityType: "backup",
        entityId: "restore",
        action: "restore_backup",
        summary: `Menjalankan recovery backup JSON (${restoredCount} item diperiksa)`,
      });

      return NextResponse.json({ success: true, restoredCount });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
