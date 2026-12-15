import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_ASSETS } from "@/lib/demo-data";
import {
  isPartStockAsset,
  isPrinterPartStockAsset,
  isProductionPartStockAsset,
  isMechanicPartStockAsset,
  isElectronicPartStockAsset,
  isPackagingStockAsset,
  mapAssetCategoryToTxCategory,
} from "@/lib/flow/order-parts";
import { ensureFlowAssetsExtraColumns } from "@/lib/flow/ensure-inventory-columns";

export const dynamic = "force-dynamic";

function matchesAssetCategoryFilter(asset: any, category: string): boolean {
  const cat = category.toLowerCase();
  if (cat === "printer_part" || cat === "printer_parts") {
    return isPrinterPartStockAsset(asset);
  }
  if (cat === "production_part" || cat === "production_parts" || cat === "production") {
    return isProductionPartStockAsset(asset);
  }
  if (cat === "mechanic_part" || cat === "mechanic_parts") {
    return isMechanicPartStockAsset(asset);
  }
  if (cat === "electronic_part" || cat === "electronic_parts") {
    return isElectronicPartStockAsset(asset);
  }
  if (cat === "component_part" || cat === "component_parts") {
    return isPartStockAsset(asset);
  }
  if (cat === "packing" || cat === "packaging") {
    return isPackagingStockAsset(asset);
  }
  return Boolean(asset.category && asset.category.toLowerCase() === cat);
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const printerId = searchParams.get("printerId");
    const partCategory = searchParams.get("partCategory");
    const search = searchParams.get("search");

    const access = await getUserAccess(req);
    if (access.isDemo) {
      let filtered = [...DEMO_ASSETS];
      if (category && category !== "all") {
        filtered = filtered.filter((a) => matchesAssetCategoryFilter(a, category));
      }
      if (printerId && printerId !== "all") {
        filtered = filtered.filter((a) => a.printerId === printerId);
      }
      if (partCategory && partCategory !== "all") {
        filtered = filtered.filter(
          (a) => a.partCategory && a.partCategory.toLowerCase() === partCategory.toLowerCase()
        );
      }
      if (search) {
        const s = search.toLowerCase();
        filtered = filtered.filter(
          (a) =>
            a.name.toLowerCase().includes(s) ||
            (a.notes && a.notes.toLowerCase().includes(s)) ||
            (a.type && a.type.toLowerCase().includes(s)) ||
            (a.partCategory && a.partCategory.toLowerCase().includes(s))
        );
      }
      return NextResponse.json({
        success: true,
        data: filtered,
        total: filtered.length,
      });
    }

    // Jika belum login (tanpa akun / anonim) -> kembalikan data kosong
    if (isAnonymous(access)) {
      return NextResponse.json({
        success: true,
        data: [],
        total: 0,
      });
    }

    const assets = await (access.isOwner
      ? db
          .select()
          .from(schema.flowAssets)
          .orderBy(desc(schema.flowAssets.updatedAt))
      : db
          .select()
          .from(schema.flowAssets)
          .where(eq(schema.flowAssets.userId, access.userId!))
          .orderBy(desc(schema.flowAssets.updatedAt)));

    let filtered = assets;

    if (category && category !== "all") {
      filtered = filtered.filter((a) => matchesAssetCategoryFilter(a, category));
    }

    if (printerId && printerId !== "all") {
      filtered = filtered.filter((a) => a.printerId === printerId);
    }

    if (partCategory && partCategory !== "all") {
      filtered = filtered.filter(
        (a) => a.partCategory && a.partCategory.toLowerCase() === partCategory.toLowerCase()
      );
    }

    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.name.toLowerCase().includes(s) ||
          (a.notes && a.notes.toLowerCase().includes(s)) ||
          (a.type && a.type.toLowerCase().includes(s)) ||
          (a.partCategory && a.partCategory.toLowerCase().includes(s))
      );
    }

    const totalStock = filtered.reduce((acc, a) => acc + (a.quantity || 0), 0);
    const totalAssetValue = filtered.reduce(
      (acc, a) => acc + (a.quantity || 0) * (a.price || 0),
      0
    );

    return NextResponse.json({
      success: true,
      data: filtered,
      total: filtered.length,
      summary: {
        totalStock,
        totalAssetValue: Math.round(totalAssetValue),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const demoBlock = await blockIfDemo(req);
  if (demoBlock) return demoBlock;

  try {
    const body = await req.json();

    if (!body.name) {
      return NextResponse.json(
        { success: false, error: "Nama aset wajib diisi" },
        { status: 400 }
      );
    }

    const access = await getUserAccess(req);
    if (isAnonymous(access)) {
      return NextResponse.json(
        { success: false, error: "Silakan masuk ke akun Anda terlebih dahulu." },
        { status: 401 }
      );
    }

    const workspaceId = access.workspaceId || body.workspaceId || "ws_3817e3eb6c344c4da519";
    const userId = access.userId!;

    await ensureFlowAssetsExtraColumns();

    const newId = body.id || crypto.randomUUID();
    const purchaseDate = body.purchaseDate ? new Date(body.purchaseDate) : new Date();
    const numPrice = Number(body.price) || 0;
    const numQty = Number(body.quantity) || 1;
    const totalAmount = numPrice * numQty;

    // Determine category mapping for flowTransactions
    const txCategory = mapAssetCategoryToTxCategory(
      body.category,
      body.partCategory,
      body.printerId
    );

    // Auto-sync into flowTransactions (Buku Kas & Transaksi)
    let txId: string | null = null;
    const syncTransaction = body.syncTransaction !== false;

    if (syncTransaction && totalAmount > 0) {
      txId = crypto.randomUUID();
      await db.insert(schema.flowTransactions).values({
        id: txId,
        workspaceId,
        userId,
        description: body.name + (body.size ? ` (${body.size})` : ""),
        category: txCategory,
        partCategory: body.partCategory || null,
        printerId: body.printerId || null,
        type: "expense",
        amount: totalAmount,
        quantity: numQty,
        date: purchaseDate,
        productLink: body.productLink || null,
        size: body.size || null,
        storeName: (body.storeName || "").trim() || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    const [created] = await db
      .insert(schema.flowAssets)
      .values({
        id: newId,
        workspaceId,
        userId,
        name: body.name,
        category: body.category || "tool",
        partCategory: body.partCategory || null,
        printerId: body.printerId || null,
        condition: body.condition || "new",
        quantity: numQty,
        initialQuantity: numQty,
        price: numPrice,
        purchaseDate,
        notes: body.notes || null,
        productLink: body.productLink || null,
        type: body.type || null,
        size: body.size || null,
        transactionId: txId,
        storeName: (body.storeName || "").trim() || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({
      success: true,
      data: created,
      transactionId: txId,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
