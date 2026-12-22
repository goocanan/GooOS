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
      return NextResponse.json({ success: true, data: [] });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const search = (searchParams.get("search") || "").toLowerCase().trim();

    let rows = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").ideas
      : await db
          .select()
          .from(schema.forgeIdeas)
          .where(eq(schema.forgeIdeas.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeIdeas.updatedAt));

    if (status && status !== "all") {
      rows = rows.filter((r) => r.status === status);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.title.toLowerCase().includes(search) ||
          (r.description || "").toLowerCase().includes(search) ||
          (r.rawInput || "").toLowerCase().includes(search) ||
          (r.category || "").toLowerCase().includes(search)
      );
    }

    return NextResponse.json({ success: true, data: rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();

    // Quick Capture allows raw text without mandatory category/priority/status
    const rawInput = typeof body.rawInput === "string" ? body.rawInput.trim() : "";
    const titleInput = typeof body.title === "string" ? body.title.trim() : "";
    const finalTitle =
      titleInput ||
      (rawInput.length > 90 ? `${rawInput.slice(0, 87)}...` : rawInput);

    if (!finalTitle) {
      return NextResponse.json(
        { success: false, error: "Masukkan judul atau catatan ide terlebih dahulu." },
        { status: 400 }
      );
    }

    const id = `idea_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const [created] = await db
      .insert(schema.forgeIdeas)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        title: finalTitle,
        description: body.description || rawInput || null,
        rawInput: rawInput || finalTitle,
        problemStatement: body.problemStatement || null,
        proposedSolution: body.proposedSolution || null,
        category: body.category || null,
        tags: Array.isArray(body.tags) ? body.tags : [],
        status: body.status || "inbox",
        priority: body.priority || "medium",
        potential: typeof body.potential === "number" ? body.potential : 3,
        feasibility: typeof body.feasibility === "number" ? body.feasibility : 3,
        estimatedEffort: body.estimatedEffort || "medium",
        features: Array.isArray(body.features) ? body.features : [],
        risks: Array.isArray(body.risks) ? body.risks : [],
        referencesList: Array.isArray(body.referencesList) ? body.referencesList : [],
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      return NextResponse.json({ success: false, error: "Gagal menyimpan ide." }, { status: 500 });
    }

    // Auto-create Knowledge Graph node so ideas stay connected
    await db.insert(schema.forgeGraphNodes).values({
      id: `gn_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      nodeType: "idea",
      entityId: id,
      label: `Idea: ${finalTitle.slice(0, 48)}`,
      summary: body.description || rawInput || null,
      groupName: body.category || "Ideas",
      color: "#f59e0b",
      posX: 160 + Math.round(Math.random() * 480),
      posY: 120 + Math.round(Math.random() * 320),
      createdBy: ctx.userId,
    });

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "idea",
      entityId: id,
      action: body.isQuickCapture ? "quick_capture" : "create",
      summary: `Menyimpan ide baru: '${finalTitle}'`,
      afterData: { status: created.status, category: created.category },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
