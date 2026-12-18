import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";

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

    const updates: Record<string, any> = {
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    };
    const fields = [
      "projectId",
      "title",
      "objective",
      "targetAudience",
      "angle",
      "hook",
      "script",
      "shotList",
      "storyboard",
      "checklist",
      "platform",
      "format",
      "platformVariants",
      "status",
      "publishNotes",
      "relatedTaskIds",
      "assets",
    ];
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f];
    }
    if (body.publishDate !== undefined) {
      updates.publishDate = body.publishDate ? new Date(body.publishDate) : null;
    }

    const [updated] = await db
      .update(schema.forgeContentPieces)
      .set(updates)
      .where(
        and(
          eq(schema.forgeContentPieces.id, id),
          eq(schema.forgeContentPieces.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Konten tidak ditemukan." }, { status: 404 });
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
      .delete(schema.forgeContentPieces)
      .where(
        and(
          eq(schema.forgeContentPieces.id, id),
          eq(schema.forgeContentPieces.workspaceId, ctx.workspaceId)
        )
      );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
