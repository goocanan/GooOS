import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { recordForgeAudit } from "@/lib/forge/audit";
import { recalculateProjectProgress } from "@/lib/forge/progress";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    let rows = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").tasks
      : await db
          .select()
          .from(schema.forgeTasks)
          .where(eq(schema.forgeTasks.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeTasks.updatedAt));

    if (projectId && projectId !== "all") {
      rows = rows.filter((t) => t.projectId === projectId);
    }

    return NextResponse.json({ success: true, data: rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ success: false, error: "Judul task wajib diisi." }, { status: 400 });
    }

    const status = body.status || "todo";
    let isNextAction = Boolean(body.isNextAction);
    if (isNextAction && (status === "done" || status === "cancelled")) {
      return NextResponse.json(
        {
          success: false,
          error: "Task dengan status Done atau Cancelled tidak boleh menjadi Next Action.",
        },
        { status: 400 }
      );
    }

    if (isNextAction && body.projectId) {
      await db
        .update(schema.forgeTasks)
        .set({ isNextAction: false })
        .where(eq(schema.forgeTasks.projectId, body.projectId));
    }

    const id = `task_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const [created] = await db
      .insert(schema.forgeTasks)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId: body.projectId || null,
        milestoneId: body.milestoneId || null,
        parentTaskId: body.parentTaskId || null,
        title,
        description: body.description || null,
        status,
        priority: body.priority || "medium",
        startDate: body.startDate ? new Date(body.startDate) : null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        estimatedMinutes: body.estimatedMinutes ? Number(body.estimatedMinutes) : null,
        actualMinutes: body.actualMinutes ? Number(body.actualMinutes) : null,
        isNextAction,
        dependencies: Array.isArray(body.dependencies) ? body.dependencies : [],
        checklist: Array.isArray(body.checklist) ? body.checklist : [],
        relatedComponentId: body.relatedComponentId || null,
        relatedDocumentId: body.relatedDocumentId || null,
        relatedContentId: body.relatedContentId || null,
        notes: body.notes || null,
        completedAt: status === "done" ? now : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (body.projectId) {
      await recalculateProjectProgress(ctx.workspaceId, body.projectId);
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "task",
      entityId: id,
      action: "create",
      summary: `Membuat task '${title}'${isNextAction ? " (Next Action)" : ""}`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
