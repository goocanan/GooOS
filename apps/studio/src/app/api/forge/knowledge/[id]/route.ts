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
      .from(schema.forgeKnowledgeDocs)
      .where(
        and(
          eq(schema.forgeKnowledgeDocs.id, id),
          eq(schema.forgeKnowledgeDocs.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ success: false, error: "Dokumen tidak ditemukan." }, { status: 404 });
    }

    const shouldVersion =
      (body.content !== undefined && body.content !== existing.content) ||
      (body.status !== undefined && body.status !== existing.status) ||
      (body.title !== undefined && body.title !== existing.title);

    const nextVersion = shouldVersion ? existing.version + 1 : existing.version;
    const reason = body.changeReason || "Pembaruan isi atau status dokumen";

    const [updated] = await db
      .update(schema.forgeKnowledgeDocs)
      .set({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.summary !== undefined ? { summary: body.summary } : {}),
        ...(body.content !== undefined ? { content: body.content } : {}),
        ...(body.scope !== undefined ? { scope: body.scope } : {}),
        ...(body.docType !== undefined ? { docType: body.docType } : {}),
        ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
        ...(body.externalUrl !== undefined ? { externalUrl: body.externalUrl } : {}),
        ...(body.fileRefs !== undefined ? { fileRefs: body.fileRefs } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        version: nextVersion,
        changeReason: reason,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      })
      .where(eq(schema.forgeKnowledgeDocs.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Gagal memperbarui dokumen." }, { status: 500 });
    }

    if (shouldVersion) {
      await db.insert(schema.forgeKnowledgeVersions).values({
        id: `kver_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        documentId: id,
        version: nextVersion,
        title: updated.title,
        content: updated.content,
        status: updated.status,
        changeReason: reason,
        changedBy: ctx.userId,
      });

      await recordForgeAudit({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entityType: "knowledge",
        entityId: id,
        action: "update_version",
        summary: `Revisi v${nextVersion} dokumen '${updated.title}'`,
        reason,
        beforeData: { version: existing.version, status: existing.status },
        afterData: { version: nextVersion, status: updated.status },
      });
    }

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
    await db
      .delete(schema.forgeKnowledgeDocs)
      .where(
        and(
          eq(schema.forgeKnowledgeDocs.id, id),
          eq(schema.forgeKnowledgeDocs.workspaceId, ctx.workspaceId)
        )
      );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
