import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, data: [], snapshots: [] });
    }

    const pieces = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").contentPieces
      : await db
          .select()
          .from(schema.forgeContentPieces)
          .where(eq(schema.forgeContentPieces.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeContentPieces.updatedAt));

    const snapshots = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").contentSnapshots
      : await db
          .select()
          .from(schema.forgeContentSnapshots)
          .where(eq(schema.forgeContentSnapshots.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeContentSnapshots.snapshotDate));

    return NextResponse.json({ success: true, data: pieces, snapshots });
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
      return NextResponse.json({ success: false, error: "Judul konten wajib diisi." }, { status: 400 });
    }

    const id = `cnt_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const [created] = await db
      .insert(schema.forgeContentPieces)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId: body.projectId || null,
        title,
        objective: body.objective || null,
        targetAudience: body.targetAudience || null,
        angle: body.angle || null,
        hook: body.hook || null,
        script: body.script || null,
        shotList: Array.isArray(body.shotList) ? body.shotList : [],
        storyboard: Array.isArray(body.storyboard) ? body.storyboard : [],
        checklist: Array.isArray(body.checklist) ? body.checklist : [],
        platform: body.platform || "youtube",
        format: body.format || "YouTube Long Form",
        platformVariants: Array.isArray(body.platformVariants) ? body.platformVariants : [],
        status: body.status || "idea",
        publishDate: body.publishDate ? new Date(body.publishDate) : null,
        publishNotes: body.publishNotes || null,
        relatedTaskIds: Array.isArray(body.relatedTaskIds) ? body.relatedTaskIds : [],
        assets: Array.isArray(body.assets) ? body.assets : [],
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      return NextResponse.json({ success: false, error: "Gagal menyimpan content piece." }, { status: 500 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "content",
      entityId: id,
      action: "create",
      summary: `Membuat content piece '${title}' (${created.format})`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
