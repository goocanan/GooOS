import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { recordForgeAudit } from "@/lib/forge/audit";
import { countActiveProjects, MAX_ACTIVE_PROJECTS } from "@/lib/forge/progress";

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
      .from(schema.forgeProjects)
      .where(
        and(
          eq(schema.forgeProjects.id, id),
          eq(schema.forgeProjects.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    // Milestone sub-actions
    if (body.action === "add_milestone") {
      const [ms] = await db
        .insert(schema.forgeProjectMilestones)
        .values({
          id: `ms_${crypto.randomUUID().slice(0, 10)}`,
          workspaceId: ctx.workspaceId,
          projectId: id,
          title: body.title || "Milestone Baru",
          description: body.description || null,
          status: body.status || "pending",
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          sortOrder: Number(body.sortOrder) || 0,
        })
        .returning();
      return NextResponse.json({ success: true, data: ms });
    }

    if (body.action === "update_milestone" && body.milestoneId) {
      const [ms] = await db
        .update(schema.forgeProjectMilestones)
        .set({
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.status !== undefined
            ? {
                status: body.status,
                completedAt: body.status === "completed" ? new Date() : null,
              }
            : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
            : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.forgeProjectMilestones.id, body.milestoneId),
            eq(schema.forgeProjectMilestones.workspaceId, ctx.workspaceId)
          )
        )
        .returning();
      return NextResponse.json({ success: true, data: ms });
    }

    if (body.action === "delete_milestone" && body.milestoneId) {
      await db
        .delete(schema.forgeProjectMilestones)
        .where(
          and(
            eq(schema.forgeProjectMilestones.id, body.milestoneId),
            eq(schema.forgeProjectMilestones.workspaceId, ctx.workspaceId)
          )
        );
      return NextResponse.json({ success: true });
    }

    // Validate Next Action task rule (PRD 5.3: cannot reference Done or Cancelled task)
    if (body.nextActionTaskId) {
      const [targetTask] = await db
        .select()
        .from(schema.forgeTasks)
        .where(
          and(
            eq(schema.forgeTasks.id, body.nextActionTaskId),
            eq(schema.forgeTasks.workspaceId, ctx.workspaceId)
          )
        )
        .limit(1);

      if (targetTask && (targetTask.status === "done" || targetTask.status === "cancelled")) {
        return NextResponse.json(
          {
            success: false,
            error: "Next Action tidak boleh mengacu pada task berstatus Done atau Cancelled.",
          },
          { status: 400 }
        );
      }

      // Sync isNextAction flag across project tasks
      await db
        .update(schema.forgeTasks)
        .set({ isNextAction: false })
        .where(eq(schema.forgeTasks.projectId, id));

      if (targetTask) {
        await db
          .update(schema.forgeTasks)
          .set({ isNextAction: true, updatedBy: ctx.userId, updatedAt: new Date() })
          .where(eq(schema.forgeTasks.id, targetTask.id));
        body.nextActionText = targetTask.title;
      }
    }

    if (body.status === "active" && existing.status !== "active") {
      const activeCount = await countActiveProjects(ctx.workspaceId, id);
      if (activeCount >= MAX_ACTIVE_PROJECTS) {
        return NextResponse.json(
          {
            success: false,
            error: `Batas maksimal ${MAX_ACTIVE_PROJECTS} proyek aktif tercapai. Ubah status atau selesaikan salah satu proyek aktif terlebih dahulu.`,
          },
          { status: 409 }
        );
      }
    }

    const updates: Record<string, any> = {
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    };
    const fields = [
      "name",
      "description",
      "objectives",
      "scope",
      "status",
      "priority",
      "template",
      "nextActionTaskId",
      "nextActionText",
      "progress",
      "externalRefs",
      "isArchived",
    ];
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f];
    }
    if (body.startDate !== undefined) {
      updates.startDate = body.startDate ? new Date(body.startDate) : null;
    }
    if (body.targetDate !== undefined) {
      updates.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    }
    if (body.status === "completed" && !existing.completionDate) {
      updates.completionDate = new Date();
      updates.progress = 100;
    }

    const [updated] = await db
      .update(schema.forgeProjects)
      .set(updates)
      .where(
        and(
          eq(schema.forgeProjects.id, id),
          eq(schema.forgeProjects.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Gagal memperbarui proyek." }, { status: 500 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "project",
      entityId: id,
      action: "update",
      summary: `Memperbarui proyek '${updated.name}' (status: ${updated.status})`,
      beforeData: { status: existing.status, progress: existing.progress },
      afterData: { status: updated.status, progress: updated.progress },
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
    const [archived] = await db
      .update(schema.forgeProjects)
      .set({ isArchived: true, status: "archived", updatedBy: ctx.userId, updatedAt: new Date() })
      .where(
        and(
          eq(schema.forgeProjects.id, id),
          eq(schema.forgeProjects.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!archived) {
      return NextResponse.json({ success: false, error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "project",
      entityId: id,
      action: "archive",
      summary: `Mengarsipkan proyek '${archived.name}'`,
    });

    return NextResponse.json({ success: true, data: archived });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
