import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { ensurePrintGuidesTable } from "@/lib/gooprint/ensure-table";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await ensurePrintGuidesTable();
    const access = await getUserAccess(req);
    if (access.isDemo) {
      return NextResponse.json({ success: false, error: "Mode demo hanya bisa membaca." }, { status: 403 });
    }
    if (isAnonymous(access)) {
      return NextResponse.json({ success: false, error: "Silakan login terlebih dahulu." }, { status: 401 });
    }
    if (!access.workspaceId) {
      return NextResponse.json({ success: false, error: "Akun belum memiliki workspace." }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const updates: Record<string, any> = { updatedAt: new Date() };
    const allowed = [
      "title",
      "category",
      "summary",
      "printer",
      "nozzle",
      "material",
      "slicerSettings",
      "content",
      "images",
    ];
    for (const f of allowed) {
      if (body[f] !== undefined) updates[f] = body[f];
    }

    const [updated] = await db
      .update(schema.printGuides)
      .set(updates)
      .where(
        and(
          eq(schema.printGuides.id, id),
          eq(schema.printGuides.workspaceId, access.workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Artikel tidak ditemukan." }, { status: 404 });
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
  try {
    await ensurePrintGuidesTable();
    const access = await getUserAccess(req);
    if (access.isDemo) {
      return NextResponse.json({ success: false, error: "Mode demo hanya bisa membaca." }, { status: 403 });
    }
    if (isAnonymous(access)) {
      return NextResponse.json({ success: false, error: "Silakan login terlebih dahulu." }, { status: 401 });
    }
    if (!access.workspaceId) {
      return NextResponse.json({ success: false, error: "Akun belum memiliki workspace." }, { status: 403 });
    }

    const { id } = await params;
    await db
      .delete(schema.printGuides)
      .where(
        and(
          eq(schema.printGuides.id, id),
          eq(schema.printGuides.workspaceId, access.workspaceId)
        )
      );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
