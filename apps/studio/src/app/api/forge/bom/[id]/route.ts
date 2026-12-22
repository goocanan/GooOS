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

    const updates: Record<string, any> = { updatedAt: new Date() };
    const allowed = [
      "parentBomId",
      "componentId",
      "customName",
      "itemType",
      "unit",
      "requiredQty",
      "allocatedQty",
      "actualUsedQty",
      "estimatedUnitPrice",
      "actualUnitPrice",
      "currency",
      "substitutionComponentId",
      "stockStatus",
      "storeLink",
      "priceCheckedDate",
      "notes",
      "sortOrder",
    ];
    for (const f of allowed) {
      if (body[f] !== undefined) updates[f] = body[f];
    }

    const [updated] = await db
      .update(schema.forgeBomItems)
      .set(updates)
      .where(
        and(
          eq(schema.forgeBomItems.id, id),
          eq(schema.forgeBomItems.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Item BOM tidak ditemukan." }, { status: 404 });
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
      .delete(schema.forgeBomItems)
      .where(
        and(
          eq(schema.forgeBomItems.id, id),
          eq(schema.forgeBomItems.workspaceId, ctx.workspaceId)
        )
      );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
