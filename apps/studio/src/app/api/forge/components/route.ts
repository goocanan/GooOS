import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { DEMO_INVENTORY } from "@/lib/demo-data";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, data: [], gooflowCatalog: [] });
    }

    const { searchParams } = new URL(req.url);
    const includeGooFlow = searchParams.get("includeGooFlow") === "1";

    const rows = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").components
      : await db
          .select()
          .from(schema.forgeComponents)
          .where(eq(schema.forgeComponents.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeComponents.updatedAt));

    let gooflowCatalog: Array<{
      externalApp: "GooFlow";
      externalType: "asset" | "filament";
      externalId: string;
      name: string;
      category: string;
      unit: string;
      qty: number;
      unitPrice: number;
      storeName?: string | null;
    }> = [];

    if (includeGooFlow) {
      if (ctx.isDemo) {
        gooflowCatalog = DEMO_INVENTORY.slice(0, 12).map((s) => ({
          externalApp: "GooFlow",
          externalType: "filament",
          externalId: s.id,
          name: `${s.brand} ${s.materialType} ${s.color}`,
          category: "3D printing materials",
          unit: "gram",
          qty: Number(s.currentWeight || 0),
          unitPrice: Number(s.pricePerGram || 0),
          storeName: (s as any).storeName || null,
        }));
      } else {
        const [assets, spools] = await Promise.all([
          db.select().from(schema.flowAssets),
          db.select().from(schema.flowInventory),
        ]);

        gooflowCatalog = [
          ...assets.map((a) => ({
            externalApp: "GooFlow" as const,
            externalType: "asset" as const,
            externalId: a.id,
            name: a.name,
            category: a.partCategory || a.category || "Mechanical parts",
            unit: "pcs",
            qty: Number(a.quantity || 0),
            unitPrice: Number(a.price || 0),
            storeName: a.storeName || null,
          })),
          ...spools.map((s) => ({
            externalApp: "GooFlow" as const,
            externalType: "filament" as const,
            externalId: s.id,
            name: `${s.brand} ${s.materialType} ${s.color}`,
            category: "3D printing materials",
            unit: "gram",
            qty: Number(s.currentWeight || 0),
            unitPrice: Number(s.pricePerGram || 0),
            storeName: s.storeName || null,
          })),
        ];
      }
    }

    return NextResponse.json({ success: true, data: rows, gooflowCatalog });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();

    // Live read-only GooFlow stock lookup & reference sync
    if (body.action === "sync_gooflow_stock") {
      const [components, assets, spools] = await Promise.all([
        db
          .select()
          .from(schema.forgeComponents)
          .where(eq(schema.forgeComponents.workspaceId, ctx.workspaceId)),
        db.select().from(schema.flowAssets),
        db.select().from(schema.flowInventory),
      ]);

      const syncedTime = new Date();
      let syncedCount = 0;
      let missingCount = 0;

      for (const comp of components) {
        if (!comp.externalId || comp.externalApp !== "GooFlow") {
          continue;
        }

        const matchedAsset = assets.find((a) => a.id === comp.externalId);
        if (matchedAsset) {
          await db
            .update(schema.forgeComponents)
            .set({
              stockSource: "gooflow",
              externalApp: "GooFlow",
              externalId: matchedAsset.id,
              stockReference: `GooFlow Asset (${matchedAsset.storeName || "Warehouse"})`,
              manualStockQty: Number(matchedAsset.quantity || 0),
              stockSyncedAt: syncedTime,
              updatedBy: ctx.userId,
              updatedAt: syncedTime,
            })
            .where(eq(schema.forgeComponents.id, comp.id));
          syncedCount++;
          continue;
        }

        const matchedSpool = spools.find((s) => s.id === comp.externalId);
        if (matchedSpool) {
          const normBrand = String(matchedSpool.brand || "").trim().toLowerCase();
          const normMat = String(matchedSpool.materialType || "").trim().toLowerCase();
          const normColor = String(matchedSpool.color || "").trim().toLowerCase();
          const totalGrams = spools
            .filter(
              (s) =>
                String(s.brand || "").trim().toLowerCase() === normBrand &&
                String(s.materialType || "").trim().toLowerCase() === normMat &&
                String(s.color || "").trim().toLowerCase() === normColor
            )
            .reduce((acc, s) => acc + Number(s.currentWeight || 0), 0);

          await db
            .update(schema.forgeComponents)
            .set({
              stockSource: "gooflow",
              externalApp: "GooFlow",
              externalId: matchedSpool.id,
              stockReference: `GooFlow Filament (${matchedSpool.brand} ${matchedSpool.materialType} ${matchedSpool.color})`,
              manualStockQty: Math.round(totalGrams),
              estimatedPrice: Number(matchedSpool.pricePerGram || comp.estimatedPrice),
              stockSyncedAt: syncedTime,
              updatedBy: ctx.userId,
              updatedAt: syncedTime,
            })
            .where(eq(schema.forgeComponents.id, comp.id));
          syncedCount++;
          continue;
        }

        // Linked item no longer exists in GooFlow -> mark stock unknown ("cek stok")
        await db
          .update(schema.forgeComponents)
          .set({
            manualStockQty: null,
            stockSyncedAt: syncedTime,
            updatedBy: ctx.userId,
            updatedAt: syncedTime,
          })
          .where(eq(schema.forgeComponents.id, comp.id));
        missingCount++;
      }

      await recordForgeAudit({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entityType: "component",
        entityId: "gooflow_sync",
        action: "sync_gooflow_stock",
        summary: `Sinkronisasi read-only stok GooFlow: ${syncedCount} terhubung, ${missingCount} tidak ditemukan.`,
      });

      return NextResponse.json({
        success: true,
        syncedCount,
        missingCount,
        syncedAt: syncedTime.toISOString(),
      });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ success: false, error: "Nama komponen wajib diisi." }, { status: 400 });
    }

    // GooFlow is the only source of components and stock
    if (body.externalApp !== "GooFlow" || !body.externalId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Komponen hanya dapat diambil dari GooFlow. Untuk barang yang belum dibeli, tambahkan baris BOM berstatus 'belum punya'.",
        },
        { status: 403 }
      );
    }

    // Reuse existing component if importing an already-linked GooFlow item
    const [existingLinked] = await db
      .select()
      .from(schema.forgeComponents)
      .where(
        and(
          eq(schema.forgeComponents.workspaceId, ctx.workspaceId),
          eq(schema.forgeComponents.externalApp, "GooFlow"),
          eq(schema.forgeComponents.externalId, body.externalId)
        )
      )
      .limit(1);

    if (existingLinked) {
      return NextResponse.json({
        success: true,
        data: existingLinked,
        reused: true,
      });
    }

    const id = `comp_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const [created] = await db
      .insert(schema.forgeComponents)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        name,
        category: body.category || "Electronic components",
        manufacturer: body.manufacturer || null,
        partNumber: body.partNumber || null,
        description: body.description || null,
        specifications: body.specifications || {},
        datasheetUrl: body.datasheetUrl || null,
        referenceLinks: Array.isArray(body.referenceLinks) ? body.referenceLinks : [],
        unit: body.unit || "pcs",
        estimatedPrice: Number(body.estimatedPrice) || 0,
        currency: body.currency || "IDR",
        preferredSupplier: body.preferredSupplier || null,
        stockReference: body.stockReference || null,
        manualStockQty:
          body.manualStockQty !== undefined && body.manualStockQty !== ""
            ? Number(body.manualStockQty)
            : null,
        stockSource: body.externalApp === "GooFlow" ? "gooflow" : "manual",
        stockSyncedAt: body.externalApp === "GooFlow" ? now : null,
        externalApp: body.externalApp || null,
        externalId: body.externalId || null,
        alternatives: Array.isArray(body.alternatives) ? body.alternatives : [],
        notes: body.notes || null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!created) {
      return NextResponse.json({ success: false, error: "Gagal menyimpan komponen." }, { status: 500 });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "component",
      entityId: id,
      action: "create",
      summary: `Menambahkan komponen '${name}' (${created.category})`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
