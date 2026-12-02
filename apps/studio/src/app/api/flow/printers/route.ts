import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq, or } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_PRINTERS } from "@/lib/demo-data";
import { isPrinterPartStockAsset } from "@/lib/flow/order-parts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const access = await getUserAccess(req);
    if (access.isDemo) {
      return NextResponse.json({
        success: true,
        data: DEMO_PRINTERS,
        total: DEMO_PRINTERS.length,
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

    const printers = await (access.isOwner
      ? db
          .select()
          .from(schema.flowPrinters)
          .orderBy(desc(schema.flowPrinters.createdAt))
      : db
          .select()
          .from(schema.flowPrinters)
          .where(eq(schema.flowPrinters.userId, access.userId!))
          .orderBy(desc(schema.flowPrinters.createdAt)));

    const assets = await (access.isOwner
      ? db.select().from(schema.flowAssets)
      : db
          .select()
          .from(schema.flowAssets)
          .where(eq(schema.flowAssets.userId, access.userId!)));

    // Group printer sparepart assets by printer (strictly separated from product component parts)
    const enrichedPrinters = printers.map((p) => {
      const printerParts = assets.filter((a) => {
        if (!isPrinterPartStockAsset(a as any)) return false;
        if (a.printerId === p.id) return true;
        // fallback matching by printer name in part name
        if (!a.printerId && p.name) {
          const pNameLower = p.name.toLowerCase();
          const aNameLower = a.name.toLowerCase();
          if (pNameLower.includes("a1") && aNameLower.includes("a1")) return true;
          if (pNameLower.includes("creality") && aNameLower.includes("creality")) return true;
        }
        return false;
      });

      const totalPartsCount = printerParts.reduce((acc, part) => acc + (part.quantity || 1), 0);
      const totalPartsValue = printerParts.reduce((acc, part) => acc + (part.price || 0) * (part.quantity || 1), 0);

      // Check maintenance status
      let maintenanceStatus: "ok" | "due_soon" | "overdue" = "ok";
      if (p.nextMaintenanceDate) {
        const nextDate = new Date(p.nextMaintenanceDate).getTime();
        const now = Date.now();
        const diffDays = Math.ceil((nextDate - now) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
          maintenanceStatus = "overdue";
        } else if (diffDays <= 7) {
          maintenanceStatus = "due_soon";
        }
      }

      return {
        ...p,
        parts: printerParts,
        totalPartsCount,
        totalPartsValue: Math.round(totalPartsValue),
        maintenanceStatus,
      };
    });

    // Also get general printer parts (not tied to a specific printer)
    const generalParts = assets.filter((a) => {
      if (!isPrinterPartStockAsset(a as any)) return false;
      const matched = printers.some((p) => {
        if (a.printerId === p.id) return true;
        const pNameLower = p.name.toLowerCase();
        const aNameLower = a.name.toLowerCase();
        if (pNameLower.includes("a1") && aNameLower.includes("a1")) return true;
        if (pNameLower.includes("creality") && aNameLower.includes("creality")) return true;
        return false;
      });
      return !matched;
    });

    const fleetPurchaseValue = printers.reduce((acc, p) => acc + (p.purchasePrice || 0), 0);
    const totalPartsValue = assets
      .filter((a) => isPrinterPartStockAsset(a as any))
      .reduce((acc, a) => acc + (a.price || 0) * (a.quantity || 1), 0);

    return NextResponse.json({
      success: true,
      data: enrichedPrinters,
      generalParts,
      summary: {
        totalPrinters: printers.length,
        fleetPurchaseValue: Math.round(fleetPurchaseValue),
        totalPartsValue: Math.round(totalPartsValue),
        totalAssetsValue: Math.round(fleetPurchaseValue + totalPartsValue),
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

    if (!body.name || !body.model) {
      return NextResponse.json(
        { success: false, error: "Nama printer dan tipe model wajib diisi" },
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

    const newId = body.id || crypto.randomUUID();
    const purchaseDate = body.purchaseDate ? new Date(body.purchaseDate) : new Date();
    const intervalDays = Number(body.maintenanceIntervalDays) || 30;

    const nextMaintenance = new Date();
    nextMaintenance.setDate(nextMaintenance.getDate() + intervalDays);

    const defaultChecklist = [
      {
        id: "clean_bed",
        title: "Pembersihan Bed Plate / Sheet",
        frequency: "Setiap 5-10 print",
        lastCompleted: new Date().toISOString().split("T")[0],
        done: true,
      },
      {
        id: "lube_rails",
        title: "Pelumasan Linear Rail / Rods & Lead Screw",
        frequency: `Setiap ${intervalDays} hari`,
        lastCompleted: new Date().toISOString().split("T")[0],
        done: true,
      },
      {
        id: "clean_nozzle",
        title: "Pemeriksaan & Pembersihan Nozzle",
        frequency: "Setiap 50 jam cetak",
        lastCompleted: new Date().toISOString().split("T")[0],
        done: true,
      },
      {
        id: "check_belts",
        title: "Cek Ketegangan Belt & Retensioning",
        frequency: "Setiap 3 bulan",
        lastCompleted: new Date().toISOString().split("T")[0],
        done: true,
      },
    ];

    const [created] = await db
      .insert(schema.flowPrinters)
      .values({
        id: newId,
        workspaceId,
        userId,
        name: body.name,
        model: body.model,
        status: body.status || "idle",
        purchasePrice: Number(body.purchasePrice) || 0,
        purchaseDate,
        serialNumber: body.serialNumber || null,
        buildVolume: body.buildVolume || null,
        nozzleInstalled: body.nozzleInstalled || "0.4mm Standard",
        bedPlateInstalled: body.bedPlateInstalled || "Textured PEI Plate",
        maintenanceIntervalDays: intervalDays,
        lastMaintenanceDate: new Date(),
        nextMaintenanceDate: nextMaintenance,
        maintenanceChecklist: body.maintenanceChecklist || defaultChecklist,
        notes: body.notes || null,
        productLink: body.productLink || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    // Auto-sync into flowTransactions (Buku Kas & Transaksi)
    let txId: string | null = null;
    const purchasePriceNum = Number(body.purchasePrice) || 0;
    if (body.syncTransaction !== false && purchasePriceNum > 0) {
      txId = crypto.randomUUID();
      await db.insert(schema.flowTransactions).values({
        id: txId,
        workspaceId,
        userId,
        description: `${body.name} (${body.model})`,
        category: "printer",
        type: "expense",
        amount: purchasePriceNum,
        quantity: 1,
        date: purchaseDate,
        printerId: newId,
        productLink: body.productLink || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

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
