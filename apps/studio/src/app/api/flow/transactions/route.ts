import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_TRANSACTIONS } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type"); // income | expense | all
    const category = searchParams.get("category");
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : null;

    const access = await getUserAccess(req);
    if (access.isDemo) {
      let filtered = [...DEMO_TRANSACTIONS];
      if (type && type !== "all") {
        filtered = filtered.filter((t) => t.type === type);
      }
      if (category && category !== "all") {
        filtered = filtered.filter(
          (t) => t.category && t.category.toLowerCase() === category.toLowerCase()
        );
      }
      const totalIncome = filtered
        .filter((t) => t.type === "income")
        .reduce((acc, t) => acc + (t.amount || 0), 0);
      const totalExpense = filtered
        .filter((t) => t.type === "expense")
        .reduce((acc, t) => acc + (t.amount || 0), 0);

      const resultData = limit ? filtered.slice(0, limit) : filtered;

      return NextResponse.json({
        success: true,
        data: resultData,
        total: filtered.length,
        summary: {
          totalIncome: Math.round(totalIncome),
          totalExpense: Math.round(totalExpense),
          netProfit: Math.round(totalIncome - totalExpense),
        },
      });
    }

    // Jika belum login (tanpa akun / anonim) -> kembalikan data kosong
    if (isAnonymous(access)) {
      return NextResponse.json({
        success: true,
        data: [],
        total: 0,
        summary: {
          totalIncome: 0,
          totalExpense: 0,
          netProfit: 0,
        },
      });
    }

    const allTx = await (access.isOwner
      ? db
          .select()
          .from(schema.flowTransactions)
          .orderBy(desc(schema.flowTransactions.date))
      : db
          .select()
          .from(schema.flowTransactions)
          .where(eq(schema.flowTransactions.userId, access.userId!))
          .orderBy(desc(schema.flowTransactions.date)));

    let filtered = allTx;
    if (type && type !== "all") {
      filtered = filtered.filter((t) => t.type === type);
    }
    if (category && category !== "all") {
      filtered = filtered.filter(
        (t) => t.category && t.category.toLowerCase() === category.toLowerCase()
      );
    }

    const totalIncome = allTx
      .filter((t) => t.type === "income")
      .reduce((acc, t) => acc + (t.amount || 0), 0);
    const totalExpense = allTx
      .filter((t) => t.type === "expense")
      .reduce((acc, t) => acc + (t.amount || 0), 0);

    const resultData = limit ? filtered.slice(0, limit) : filtered;

    return NextResponse.json({
      success: true,
      data: resultData,
      total: filtered.length,
      summary: {
        totalIncome: Math.round(totalIncome),
        totalExpense: Math.round(totalExpense),
        netProfit: Math.round(totalIncome - totalExpense),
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

    if (!body.description || body.amount === undefined) {
      return NextResponse.json(
        { success: false, error: "Deskripsi dan jumlah nominal wajib diisi" },
        { status: 400 }
      );
    }

    // Determine workspaceId & userId
    const access = await getUserAccess(req);
    if (isAnonymous(access)) {
      return NextResponse.json(
        { success: false, error: "Silakan masuk ke akun Anda terlebih dahulu." },
        { status: 401 }
      );
    }

    let workspaceId = access.workspaceId || body.workspaceId || "ws_3817e3eb6c344c4da519";
    let userId = access.userId!;

    const txType =
      body.transactionType === "restock"
        ? "expense"
        : body.type || body.transactionType || "expense";

    const newTxId = body.id || crypto.randomUUID();
    const dateVal = body.date ? new Date(body.date) : new Date();
    const numAmount = Number(body.amount) || 0;
    const numQty = Number(body.quantity) || 1;

    const [created] = await db
      .insert(schema.flowTransactions)
      .values({
        id: newTxId,
        workspaceId,
        userId,
        description: body.description,
        category: body.category || "other",
        partCategory: body.partCategory || null,
        printerId: body.printerId || null,
        type: txType,
        amount: numAmount,
        quantity: numQty,
        date: dateVal,
        orderId: body.orderId || null,
        inventoryId: body.inventoryId || null,
        batchId: body.batchId || null,
        productLink: body.productLink || null,
        colorHex: body.colorHex || null,
        materialType: body.materialType || null,
        size: body.size || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    // Auto-sync into flowAssets based on category (3D Printer Part, Component Part, Tool, Packaging)
    if (txType === "expense") {
      const unitPrice = numQty > 0 ? numAmount / numQty : numAmount;
      if (body.category === "parts" || body.category === "printer_part") {
        await db.insert(schema.flowAssets).values({
          id: crypto.randomUUID(),
          workspaceId,
          userId,
          name: body.description,
          category: "printer_part",
          partCategory: body.partCategory || "other_printer_part",
          printerId: body.printerId || null,
          condition: body.condition || "new",
          quantity: numQty,
          initialQuantity: numQty,
          price: unitPrice,
          purchaseDate: dateVal,
          productLink: body.productLink || null,
          notes: `Dari transaksi 3D Printer Part: ${body.description}`,
          transactionId: newTxId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else if (body.category === "component_part" || body.category === "component_parts") {
        await db.insert(schema.flowAssets).values({
          id: crypto.randomUUID(),
          workspaceId,
          userId,
          name: body.description,
          category: "component_part",
          partCategory: body.partCategory || "Lainnya",
          condition: "new",
          quantity: numQty,
          initialQuantity: numQty,
          price: unitPrice,
          size: body.size || null,
          purchaseDate: dateVal,
          productLink: body.productLink || null,
          notes: `Dari transaksi Part Komponen: ${body.description}`,
          transactionId: newTxId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else if (body.category === "tools") {
        await db.insert(schema.flowAssets).values({
          id: crypto.randomUUID(),
          workspaceId,
          userId,
          name: body.description,
          category: "tool",
          condition: "new",
          quantity: numQty,
          initialQuantity: numQty,
          price: unitPrice,
          purchaseDate: dateVal,
          productLink: body.productLink || null,
          notes: `Dari transaksi: ${body.description}`,
          transactionId: newTxId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } else if (body.category === "packaging" || body.category === "packing") {
        await db.insert(schema.flowAssets).values({
          id: crypto.randomUUID(),
          workspaceId,
          userId,
          name: body.description,
          category: "packing",
          partCategory: body.partCategory || null,
          condition: "new",
          quantity: numQty,
          initialQuantity: numQty,
          price: unitPrice,
          size: body.size || null,
          purchaseDate: dateVal,
          productLink: body.productLink || null,
          notes: `Dari transaksi: ${body.description}`,
          transactionId: newTxId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: created,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
