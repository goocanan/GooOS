import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq } from "drizzle-orm";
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
    const projectId = searchParams.get("projectId");

    let rows: any[] = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").bomItems
      : await db
          .select()
          .from(schema.forgeBomItems)
          .where(eq(schema.forgeBomItems.workspaceId, ctx.workspaceId));

    if (projectId && projectId !== "all") {
      rows = rows.filter((b) => b.projectId === projectId);
    }

    const estimatedCost = rows.reduce(
      (sum, item) =>
        item.itemType === "component"
          ? sum + Number(item.requiredQty || 0) * Number(item.estimatedUnitPrice || 0)
          : sum,
      0
    );
    const actualCost = rows.reduce(
      (sum, item) =>
        item.itemType === "component"
          ? sum + Number(item.actualUsedQty || 0) * Number(item.actualUnitPrice || 0)
          : sum,
      0
    );

    return NextResponse.json({
      success: true,
      data: rows,
      summary: { estimatedCost, actualCost },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    if (!body.projectId) {
      return NextResponse.json({ success: false, error: "Project wajib dipilih." }, { status: 400 });
    }

    const id = `bom_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const [created] = await db
      .insert(schema.forgeBomItems)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        projectId: body.projectId,
        parentBomId: body.parentBomId || null,
        componentId: body.componentId || null,
        customName: body.customName || null,
        itemType: body.itemType || "component",
        unit: body.unit || "pcs",
        requiredQty: Number(body.requiredQty) || 1,
        allocatedQty: Number(body.allocatedQty) || 0,
        actualUsedQty: Number(body.actualUsedQty) || 0,
        estimatedUnitPrice: Number(body.estimatedUnitPrice) || 0,
        actualUnitPrice: Number(body.actualUnitPrice) || 0,
        currency: body.currency || "IDR",
        substitutionComponentId: body.substitutionComponentId || null,
        stockStatus: body.stockStatus || "manual_estimate",
        storeLink: body.storeLink || null,
        priceCheckedDate: body.priceCheckedDate || null,
        notes: body.notes || null,
        sortOrder: Number(body.sortOrder) || 0,
        createdBy: ctx.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      return NextResponse.json({ success: false, error: "Gagal menyimpan item BOM." }, { status: 500 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "bom",
      entityId: id,
      action: "create",
      summary: `Menambahkan item BOM (${created.itemType}) ke proyek ${body.projectId}`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
