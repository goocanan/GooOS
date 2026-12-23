import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { ensurePrintGuidesTable } from "@/lib/gooprint/ensure-table";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensurePrintGuidesTable();
    const access = await getUserAccess(req);
    if (access.isDemo) {
      return NextResponse.json({ success: true, data: [], isDemo: true });
    }
    if (isAnonymous(access)) {
      return NextResponse.json({ success: true, data: [], authenticated: false });
    }
    if (!access.workspaceId) {
      return NextResponse.json({ success: false, error: "Akun belum memiliki workspace." }, { status: 403 });
    }

    const rows = await db
      .select()
      .from(schema.printGuides)
      .where(eq(schema.printGuides.workspaceId, access.workspaceId))
      .orderBy(desc(schema.printGuides.updatedAt));

    return NextResponse.json({ success: true, data: rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensurePrintGuidesTable();
    const access = await getUserAccess(req);
    if (access.isDemo) {
      return NextResponse.json({ success: false, error: "Mode demo hanya bisa membaca." }, { status: 403 });
    }
    if (isAnonymous(access)) {
      return NextResponse.json({ success: false, error: "Silakan login terlebih dahulu." }, { status: 401 });
    }
    if (!access.workspaceId || !access.userId) {
      return NextResponse.json({ success: false, error: "Akun belum memiliki workspace." }, { status: 403 });
    }

    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ success: false, error: "Judul wajib diisi." }, { status: 400 });
    }

    const now = new Date();
    const id = `pg_${crypto.randomUUID().slice(0, 12)}`;
    const [created] = await db
      .insert(schema.printGuides)
      .values({
        id,
        workspaceId: access.workspaceId,
        title,
        category: String(body.category || "Settingan").trim(),
        summary: body.summary ? String(body.summary).trim() : null,
        printer: body.printer ? String(body.printer).trim() : null,
        nozzle: body.nozzle ? String(body.nozzle).trim() : null,
        material: body.material ? String(body.material).trim() : null,
        slicerSettings: Array.isArray(body.slicerSettings) ? body.slicerSettings : [],
        content: String(body.content || ""),
        images: Array.isArray(body.images) ? body.images : [],
        createdBy: access.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
