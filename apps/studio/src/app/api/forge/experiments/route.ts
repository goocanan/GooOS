import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) return NextResponse.json({ success: true, data: [] });

    const rows = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").experiments
      : await db
          .select()
          .from(schema.forgeExperiments)
          .where(eq(schema.forgeExperiments.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeExperiments.updatedAt));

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
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ success: false, error: "Judul eksperimen wajib diisi." }, { status: 400 });
    }

    const id = `exp_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();
    const [created] = await db
      .insert(schema.forgeExperiments)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        projectId: body.projectId || null,
        ideaId: body.ideaId || null,
        title,
        hypothesis: body.hypothesis || null,
        setupNotes: body.setupNotes || null,
        variables: Array.isArray(body.variables) ? body.variables : [],
        expectedOutcome: body.expectedOutcome || null,
        actualOutcome: body.actualOutcome || null,
        status: body.status || "planned",
        metrics: body.metrics || {},
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        conductedAt: body.conductedAt ? new Date(body.conductedAt) : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "experiment",
      entityId: id,
      action: "create",
      summary: `Membuat eksperimen '${title}'`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: "ID eksperimen wajib." }, { status: 400 });
    }

    const updates: Record<string, any> = { updatedAt: new Date() };
    const fields = [
      "projectId",
      "ideaId",
      "title",
      "hypothesis",
      "setupNotes",
      "variables",
      "expectedOutcome",
      "actualOutcome",
      "status",
      "metrics",
      "attachments",
    ];
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f];
    }
    if (body.status === "passed" || body.status === "failed" || body.status === "running") {
      updates.conductedAt = new Date();
    }

    const [updated] = await db
      .update(schema.forgeExperiments)
      .set(updates)
      .where(
        and(
          eq(schema.forgeExperiments.id, body.id),
          eq(schema.forgeExperiments.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "delete");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, error: "ID wajib" }, { status: 400 });

    await db
      .delete(schema.forgeExperiments)
      .where(and(eq(schema.forgeExperiments.id, id), eq(schema.forgeExperiments.workspaceId, ctx.workspaceId)));
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
