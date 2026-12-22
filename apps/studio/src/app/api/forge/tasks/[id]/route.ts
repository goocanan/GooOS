import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { recordForgeAudit } from "@/lib/forge/audit";
import { recalculateProjectProgress } from "@/lib/forge/progress";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { id } = await params;
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(schema.forgeTasks)
      .where(
        and(
          eq(schema.forgeTasks.id, id),
          eq(schema.forgeTasks.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Task tidak ditemukan." }, { status: 404 });
    }

    const nextStatus = body.status ?? existing.status;
    let nextActionFlag =
      body.isNextAction !== undefined ? Boolean(body.isNextAction) : existing.isNextAction;

    // PRD 5.3 rule: Next Action cannot point to Done or Cancelled task
    if (body.isNextAction === true && (nextStatus === "done" || nextStatus === "cancelled")) {
      return NextResponse.json(
        {
          success: false,
          error: "Task Done atau Cancelled tidak dapat dijadikan Next Action.",
        },
        { status: 400 }
      );
    }

    if (nextStatus === "done" || nextStatus === "cancelled") {
      nextActionFlag = false;
    }

    const targetProjectId =
      body.projectId !== undefined ? body.projectId : existing.projectId;

    if (nextActionFlag && targetProjectId) {
      await db
        .update(schema.forgeTasks)
        .set({ isNextAction: false })
        .where(eq(schema.forgeTasks.projectId, targetProjectId));
    }

    const updates: Record<string, any> = {
      isNextAction: nextActionFlag,
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    };

    const allowed = [
      "projectId",
      "milestoneId",
      "parentTaskId",
      "title",
      "description",
      "status",
      "priority",
      "estimatedMinutes",
      "actualMinutes",
      "dependencies",
      "checklist",
      "relatedComponentId",
      "relatedDocumentId",
      "relatedContentId",
      "notes",
    ];
    for (const f of allowed) {
      if (body[f] !== undefined) updates[f] = body[f];
    }
    if (body.startDate !== undefined) {
      updates.startDate = body.startDate ? new Date(body.startDate) : null;
    }
    if (body.dueDate !== undefined) {
      updates.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    }
    if (nextStatus === "done" && existing.status !== "done") {
      updates.completedAt = new Date();
    } else if (nextStatus !== "done" && existing.status === "done") {
      updates.completedAt = null;
    }

    const [updated] = await db
      .update(schema.forgeTasks)
      .set(updates)
      .where(
        and(
          eq(schema.forgeTasks.id, id),
          eq(schema.forgeTasks.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Gagal memperbarui task." }, { status: 500 });
    }

    const movedProject = Boolean(existing.projectId && existing.projectId !== targetProjectId);
    if (movedProject && existing.projectId) {
      if (existing.isNextAction) {
        await db
          .update(schema.forgeProjects)
          .set({
            nextActionTaskId: null,
            nextActionText: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.forgeProjects.id, existing.projectId));
      }
      await recalculateProjectProgress(ctx.workspaceId, existing.projectId);
    }

    if (targetProjectId) {
      // Clear project nextActionTaskId if this task just completed/cancelled
      if (
        existing.isNextAction &&
        !nextActionFlag &&
        (nextStatus === "done" || nextStatus === "cancelled")
      ) {
        await db
          .update(schema.forgeProjects)
          .set({
            nextActionTaskId: null,
            nextActionText: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.forgeProjects.id, targetProjectId));
      }
      await recalculateProjectProgress(ctx.workspaceId, targetProjectId);
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "task",
      entityId: id,
      action: "update",
      summary: `Memperbarui task '${updated.title}' (${existing.status} -> ${updated.status})`,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "delete");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { id } = await params;
    const [existing] = await db
      .select()
      .from(schema.forgeTasks)
      .where(
        and(
          eq(schema.forgeTasks.id, id),
          eq(schema.forgeTasks.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Task tidak ditemukan." }, { status: 404 });
    }

    await db.delete(schema.forgeTasks).where(eq(schema.forgeTasks.id, id));
    if (existing.projectId) {
      if (existing.isNextAction) {
        await db
          .update(schema.forgeProjects)
          .set({
            nextActionTaskId: null,
            nextActionText: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.forgeProjects.id, existing.projectId));
      }
      await recalculateProjectProgress(ctx.workspaceId, existing.projectId);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
