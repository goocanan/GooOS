import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import crypto from "crypto";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";

export const dynamic = "force-dynamic";

// Append-only snapshot creation (PRD 5.5: Snapshot baru tidak boleh menimpa catatan performa sebelumnya)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { id } = await params;
    const body = await req.json();

    const views = Number(body.views) || 0;
    const likes = Number(body.likes) || 0;
    const comments = Number(body.comments) || 0;
    const shares = Number(body.shares) || 0;
    const saves = Number(body.saves) || 0;
    const computedEr =
      views > 0
        ? Number((((likes + comments + shares + saves) / views) * 100).toFixed(2))
        : Number(body.engagementRate) || 0;

    const [created] = await db
      .insert(schema.forgeContentSnapshots)
      .values({
        id: `snap_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        contentId: id,
        platform: body.platform || "youtube",
        snapshotDate: body.snapshotDate ? new Date(body.snapshotDate) : new Date(),
        views,
        likes,
        comments,
        shares,
        saves,
        engagementRate: computedEr,
        notes: body.notes || null,
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
