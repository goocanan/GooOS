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

    if (body.manualStockQty !== undefined) {
      return NextResponse.json(
        {
          success: false,
          error: "Stok hanya dapat dibaca dari GooFlow dan tidak dapat diubah manual di GooForge.",
        },
        { status: 403 }
      );
    }

    const updates: Record<string, any> = {
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    };
    const allowed = [
      "name",
      "category",
      "manufacturer",
      "partNumber",
      "description",
      "specifications",
      "datasheetUrl",
      "referenceLinks",
      "unit",
      "estimatedPrice",
      "currency",
      "preferredSupplier",
      "stockReference",
      "stockSource",
      "externalApp",
      "externalId",
      "alternatives",
      "notes",
    ];
    for (const f of allowed) {
      if (body[f] !== undefined) updates[f] = body[f];
    }
    if (body.stockSource === "gooflow") {
      updates.stockSyncedAt = new Date();
    } else if (body.stockSource === "manual" || body.externalId === null) {
      updates.stockSyncedAt = null;
    }

    const [updated] = await db
      .update(schema.forgeComponents)
      .set(updates)
      .where(
        and(
          eq(schema.forgeComponents.id, id),
          eq(schema.forgeComponents.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Komponen tidak ditemukan." }, { status: 404 });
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
      .delete(schema.forgeComponents)
      .where(
        and(
          eq(schema.forgeComponents.id, id),
          eq(schema.forgeComponents.workspaceId, ctx.workspaceId)
        )
      );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
