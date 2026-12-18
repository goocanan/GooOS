import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { recordForgeAudit } from "@/lib/forge/audit";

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
      .from(schema.forgeIdeas)
      .where(
        and(
          eq(schema.forgeIdeas.id, id),
          eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Ide tidak ditemukan." }, { status: 404 });
    }

    // Sub-action: add relationship
    if (body.action === "add_relationship") {
      if (!body.targetId || !body.relationType) {
        return NextResponse.json({ success: false, error: "Target dan jenis relasi wajib diisi." }, { status: 400 });
      }
      const [rel] = await db
        .insert(schema.forgeIdeaRelationships)
        .values({
          id: `irel_${crypto.randomUUID().slice(0, 10)}`,
          workspaceId: ctx.workspaceId,
          sourceIdeaId: id,
          targetType: body.targetType || "idea",
          targetId: body.targetId,
          relationType: body.relationType,
          notes: body.notes || null,
          createdBy: ctx.userId,
        })
        .returning();

      return NextResponse.json({ success: true, data: rel });
    }

    if (body.action === "remove_relationship" && body.relationshipId) {
      await db
        .delete(schema.forgeIdeaRelationships)
        .where(
          and(
            eq(schema.forgeIdeaRelationships.id, body.relationshipId),
            eq(schema.forgeIdeaRelationships.workspaceId, ctx.workspaceId)
          )
        );
      return NextResponse.json({ success: true });
    }

    const updates: Record<string, any> = {
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    };

    const allowedFields = [
      "title",
      "description",
      "rawInput",
      "problemStatement",
      "proposedSolution",
      "category",
      "tags",
      "status",
      "priority",
      "potential",
      "feasibility",
      "estimatedEffort",
      "features",
      "risks",
      "referencesList",
      "attachments",
      "isArchived",
    ];
    for (const key of allowedFields) {
      if (body[key] !== undefined) {
        updates[key] = body[key];
      }
    }

    const [updated] = await db
      .update(schema.forgeIdeas)
      .set(updates)
      .where(
        and(
          eq(schema.forgeIdeas.id, id),
          eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Gagal memperbarui ide." }, { status: 500 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "idea",
      entityId: id,
      action: "update",
      summary: `Memperbarui ide '${updated.title}' (status: ${updated.status})`,
      beforeData: { status: existing.status, priority: existing.priority },
      afterData: { status: updated.status, priority: updated.priority },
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
      .from(schema.forgeIdeas)
      .where(
        and(
          eq(schema.forgeIdeas.id, id),
          eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Ide tidak ditemukan." }, { status: 404 });
    }

    // Preserve traceability if already converted (PRD rule 8.10: soft-archive referenced entities)
    if (existing.convertedProjectId) {
      const [archived] = await db
        .update(schema.forgeIdeas)
        .set({ isArchived: true, status: "archived", updatedBy: ctx.userId, updatedAt: new Date() })
        .where(eq(schema.forgeIdeas.id, id))
        .returning();

      await recordForgeAudit({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entityType: "idea",
        entityId: id,
        action: "archive",
        summary: `Mengarsipkan ide '${existing.title}' (terhubung dengan proyek ${existing.convertedProjectId})`,
      });
      return NextResponse.json({ success: true, archived: true, data: archived });
    }

    await db
      .delete(schema.forgeIdeas)
      .where(and(eq(schema.forgeIdeas.id, id), eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)));

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "idea",
      entityId: id,
      action: "delete",
      summary: `Menghapus ide '${existing.title}'`,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
