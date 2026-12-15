import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_TRANSACTIONS } from "@/lib/demo-data";
import {
  calculateInvoicePricingBreakdown,
  deriveInvoiceCategory,
  deriveInvoiceDescription,
  type TransactionInvoiceItemInput,
} from "@/lib/flow/invoice-transactions";
import { generateSpoolSku, getFilamentGroupKey } from "@/lib/filament-sku";
import { ensureFlowInventoryExtraColumns, ensureFlowAssetsExtraColumns } from "@/lib/flow/ensure-inventory-columns";
import {
  assetStockNameKey,
  assetVersionKey,
  getAssetTxCategory,
  isAssetStockTxCategory,
  normalizeStockTxCategory,
  type AssetStockRow,
} from "@/lib/flow/asset-versions";

export const dynamic = "force-dynamic";

function matchesCategoryFilter(tx: any, category: string): boolean {
  const cat = category.toLowerCase();
  const isPrinterFilter = cat === "printer_part" || cat === "parts";
  const topCat = (tx.category || "").toLowerCase();
  if (isPrinterFilter ? topCat === "printer_part" || topCat === "parts" : topCat === cat) {
    return true;
  }
  if (Array.isArray(tx.invoiceItems)) {
    return tx.invoiceItems.some((it: any) => {
      const itCat = (it?.category || "").toLowerCase();
      return isPrinterFilter ? itCat === "printer_part" || itCat === "parts" : itCat === cat;
    });
  }
  return false;
}

function buildAssetInsertForCategory(params: {
  workspaceId: string;
  userId: string;
  txId: string;
  dateVal: Date;
  category: string;
  description: string;
  quantity: number;
  unitPrice: number;
  partCategory?: string | null;
  printerId?: string | null;
  condition?: string | null;
  size?: string | null;
  productLink?: string | null;
  storeName?: string | null;
}) {
  const cat = (params.category || "").toLowerCase();
  const base = {
    id: crypto.randomUUID(),
    workspaceId: params.workspaceId,
    userId: params.userId,
    name: params.description,
    quantity: params.quantity,
    initialQuantity: params.quantity,
    price: params.unitPrice, // Harga di stok tetap memakai harga asli tiap item
    purchaseDate: params.dateVal,
    productLink: params.productLink || null,
    storeName: (params.storeName || "").trim() || null,
    transactionId: params.txId,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (cat === "parts" || cat === "printer_part") {
    return {
      ...base,
      category: "printer_part",
      partCategory: params.partCategory || "other_printer_part",
      printerId: params.printerId || null,
      condition: params.condition || "new",
      notes: `Dari transaksi 3D Printer Part: ${params.description}`,
    };
  }
  if (cat === "component_part" || cat === "component_parts") {
    return {
      ...base,
      category: "component_part",
      partCategory: params.partCategory || "Lainnya",
      condition: "new",
      size: params.size || null,
      notes: `Dari transaksi Part Komponen: ${params.description}`,
    };
  }
  if (cat === "production_part" || cat === "production_parts" || cat === "production_stuff") {
    return {
      ...base,
      category: "production_part",
      partCategory: params.partCategory || "other_production_part",
      condition: "new",
      size: params.size || null,
      notes: `Dari transaksi Production Part: ${params.description}`,
    };
  }
  if (cat === "mechanic_part" || cat === "mechanic_parts") {
    return {
      ...base,
      category: "mechanic_part",
      partCategory: params.partCategory || "other_mechanic_part",
      condition: "new",
      size: params.size || null,
      notes: `Dari transaksi Mechanic Part: ${params.description}`,
    };
  }
  if (cat === "electronic_part" || cat === "electronic_parts") {
    return {
      ...base,
      category: "electronic_part",
      partCategory: params.partCategory || "other_electronic_part",
      condition: "new",
      size: params.size || null,
      notes: `Dari transaksi Electronic Part: ${params.description}`,
    };
  }
  if (cat === "tools") {
    return {
      ...base,
      category: "tool",
      condition: "new",
      notes: `Dari transaksi: ${params.description}`,
    };
  }
  if (cat === "packaging" || cat === "packing") {
    return {
      ...base,
      category: "packing",
      partCategory: params.partCategory || null,
      condition: "new",
      size: params.size || null,
      notes: `Dari transaksi: ${params.description}`,
    };
  }
  return null;
}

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
        filtered = filtered.filter((t) => matchesCategoryFilter(t, category));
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

    const hasInvoiceItems =
      Array.isArray(body.invoiceItems) && body.invoiceItems.length > 0;

    if (!hasInvoiceItems && (!body.description || body.amount === undefined)) {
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

    const workspaceId =
      access.workspaceId || body.workspaceId || "ws_3817e3eb6c344c4da519";
    const userId = access.userId!;

    const txType =
      body.transactionType === "restock"
        ? "expense"
        : body.type || body.transactionType || "expense";

    const newTxId = body.id || crypto.randomUUID();
    const dateVal = body.date ? new Date(body.date) : new Date();

    if (hasInvoiceItems) {
      const rawItems = body.invoiceItems as TransactionInvoiceItemInput[];
      const invalidDesc = rawItems.find(
        (it) => !it.description || !String(it.description).trim()
      );
      if (invalidDesc) {
        return NextResponse.json(
          { success: false, error: "Setiap item dalam invoice wajib memiliki nama/deskripsi." },
          { status: 400 }
        );
      }

      const breakdown = calculateInvoicePricingBreakdown(
        rawItems,
        body.shippingCost,
        body.totalPaid ?? body.amount,
        body.otherFee ?? 0
      );

      if (breakdown.originalTotal <= 0 && breakdown.totalPaid <= 0) {
        return NextResponse.json(
          { success: false, error: "Masukkan harga item atau nominal pembayaran yang valid." },
          { status: 400 }
        );
      }

      const derivedCategory = deriveInvoiceCategory(breakdown.items);
      const derivedDesc = deriveInvoiceDescription(
        body.description,
        body.marketplaceSource,
        body.invoiceNumber,
        breakdown.items,
        body.storeName
      );
      const totalQty = breakdown.items.reduce((sum, it) => sum + it.quantity, 0);
      const singleItem = breakdown.items.length === 1 ? breakdown.items[0] : null;

      await ensureFlowInventoryExtraColumns();
      await ensureFlowAssetsExtraColumns();

      const created = await db.transaction(async (tx) => {
        const [insertedTx] = await tx
          .insert(schema.flowTransactions)
          .values({
            id: newTxId,
            workspaceId,
            userId,
            description: derivedDesc,
            category: derivedCategory,
            partCategory: singleItem?.partCategory || null,
            printerId: singleItem?.printerId || null,
            type: txType,
            amount: breakdown.totalPaid,
            quantity: totalQty,
            date: dateVal,
            orderId: body.orderId || null,
            inventoryId: null,
            batchId: body.batchId || null,
            productLink: singleItem?.productLink || body.productLink || null,
            colorHex: singleItem?.colorHex || null,
            materialType: singleItem?.materialType || null,
            size: singleItem?.size || null,
            invoiceNumber: body.invoiceNumber || null,
            marketplaceSource: body.marketplaceSource || null,
            storeName: body.storeName || null,
            originalAmount: breakdown.originalTotal,
            shippingCost: breakdown.shippingCost,
            otherFee: breakdown.otherFee,
            subtotalAfterShipping: breakdown.subtotalAfterShipping,
            discountAmount: breakdown.discountTotal,
            invoiceItems: breakdown.items,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning();

        const syncedItems = breakdown.items.map((it) => ({ ...it }));

        if (txType === "expense") {
          const hasFilament = syncedItems.some(
            (it) => it.category === "filament" && it.brand && it.color
          );
          const hasAssetStockItems = syncedItems.some(
            (it) =>
              (it.category || "").toLowerCase() !== "filament" &&
              isAssetStockTxCategory(it.category)
          );
          const groupSeqMap = new Map<string, number>();
          let workspaceAssets: AssetStockRow[] = [];

          if (hasAssetStockItems) {
            workspaceAssets = (await tx
              .select()
              .from(schema.flowAssets)
              .where(eq(schema.flowAssets.workspaceId, workspaceId))) as unknown as AssetStockRow[];
          }

          if (hasFilament) {
            const existingSpools = await tx
              .select({
                brand: schema.flowInventory.brand,
                materialType: schema.flowInventory.materialType,
                color: schema.flowInventory.color,
              })
              .from(schema.flowInventory)
              .where(eq(schema.flowInventory.workspaceId, workspaceId));

            for (const sp of existingSpools) {
              const key = getFilamentGroupKey(sp.brand, sp.materialType, sp.color);
              groupSeqMap.set(key, (groupSeqMap.get(key) || 0) + 1);
            }
          }

          for (let i = 0; i < syncedItems.length; i++) {
            const item = syncedItems[i]!;
            const itemCat = (item.category || "other").toLowerCase();

            // Harga di stok tetap memakai harga asli tiap item (unitPrice)
            if (itemCat === "filament" && item.brand && item.color) {
              const createdInvIds: string[] = [];
              const brand = item.brand.trim();
              const materialType = (item.materialType || "PLA").trim();
              const color = item.color.trim();
              const initW = Number(item.initialWeight) || 1000;
              const pricePerGram = initW > 0 ? item.unitPrice / initW : 0;
              const key = getFilamentGroupKey(brand, materialType, color);

              for (let q = 0; q < item.quantity; q++) {
                const nextSeq = (groupSeqMap.get(key) || 0) + 1;
                groupSeqMap.set(key, nextSeq);
                const sku = generateSpoolSku(brand, materialType, color, nextSeq);
                const invId = crypto.randomUUID();

                await tx.insert(schema.flowInventory).values({
                  id: invId,
                  workspaceId,
                  userId,
                  sku,
                  brand,
                  type: materialType,
                  version: null,
                  storeName: (body.storeName || "").trim() || null,
                  materialType,
                  color,
                  colorHex: item.colorHex || "#3b82f6",
                  currentWeight: initW,
                  initialWeight: initW,
                  pricePerGram,
                  imageUrl: null,
                  productLink: item.productLink || null,
                  lowStockThreshold: 100,
                  purchaseDate: dateVal,
                  transactionId: newTxId,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                });

                await tx.insert(schema.flowInventoryTransactions).values({
                  id: crypto.randomUUID(),
                  workspaceId,
                  inventoryId: invId,
                  transactionType: "purchase",
                  weightChange: initW,
                  notes: `Stok awal spul baru dari Invoice${
                    body.invoiceNumber ? ` #${body.invoiceNumber}` : ""
                  }`,
                  referenceId: newTxId,
                  createdAt: new Date(),
                });

                createdInvIds.push(invId);
              }

              syncedItems[i] = {
                ...item,
                inventoryIds: createdInvIds,
                inventoryId: createdInvIds[0] || null,
              };
            } else {
              const itemCatNorm = normalizeStockTxCategory(itemCat);
              const storeName = (body.storeName || "").trim() || null;

              // Nama item sama + toko sama + harga asli sama → qty stok bertambah.
              // Nama sama tapi toko / harga asli beda → simpan sebagai versi baru.
              const existingAsset = isAssetStockTxCategory(itemCat)
                ? workspaceAssets.find(
                    (a) =>
                      getAssetTxCategory(a) === itemCatNorm &&
                      assetStockNameKey(a.name, a.size) ===
                        assetStockNameKey(item.description, item.size) &&
                      assetVersionKey({
                        name: a.name,
                        size: a.size,
                        storeName: a.storeName,
                        unitPrice: a.price,
                      }) ===
                        assetVersionKey({
                          name: item.description,
                          size: item.size,
                          storeName,
                          unitPrice: item.unitPrice,
                        })
                  )
                : undefined;

              if (existingAsset) {
                const nextQty = (Number(existingAsset.quantity) || 0) + item.quantity;
                const nextInit =
                  (Number(existingAsset.initialQuantity) || 0) + item.quantity;
                await tx
                  .update(schema.flowAssets)
                  .set({
                    quantity: nextQty,
                    initialQuantity: nextInit,
                    updatedAt: new Date(),
                  })
                  .where(eq(schema.flowAssets.id, existingAsset.id));
                existingAsset.quantity = nextQty;
                existingAsset.initialQuantity = nextInit;
                syncedItems[i] = {
                  ...item,
                  assetId: existingAsset.id,
                };
              } else {
                const assetPayload = buildAssetInsertForCategory({
                  workspaceId,
                  userId,
                  txId: newTxId,
                  dateVal,
                  category: itemCat,
                  description: item.description,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  partCategory: item.partCategory,
                  printerId: item.printerId,
                  condition: item.condition,
                  size: item.size,
                  productLink: item.productLink,
                  storeName,
                });

                if (assetPayload) {
                  await tx.insert(schema.flowAssets).values(assetPayload);
                  workspaceAssets.push(assetPayload as unknown as AssetStockRow);
                  syncedItems[i] = {
                    ...item,
                    assetId: assetPayload.id,
                  };
                }
              }
            }
          }
        }

        const singleInvId =
          syncedItems.length === 1 ? syncedItems[0]?.inventoryId || null : null;

        const [finalTx] = await tx
          .update(schema.flowTransactions)
          .set({
            invoiceItems: syncedItems,
            inventoryId: singleInvId,
            updatedAt: new Date(),
          })
          .where(eq(schema.flowTransactions.id, insertedTx!.id))
          .returning();

        return finalTx || insertedTx;
      });

      return NextResponse.json({
        success: true,
        data: created,
      });
    }

    const numAmount = Number(body.amount) || 0;
    const numQty = Number(body.quantity) || 1;
    const numOrig =
      body.originalAmount !== undefined ? Number(body.originalAmount) : null;
    const numShipping =
      body.shippingCost !== undefined ? Number(body.shippingCost) : 0;
    const numOtherFee =
      body.otherFee !== undefined ? Number(body.otherFee) : 0;
    const numAfterShip =
      body.subtotalAfterShipping !== undefined
        ? Number(body.subtotalAfterShipping)
        : null;
    const numDiscount =
      body.discountAmount !== undefined ? Number(body.discountAmount) : 0;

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
        invoiceNumber: body.invoiceNumber || null,
        marketplaceSource: body.marketplaceSource || null,
        storeName: body.storeName || null,
        originalAmount: numOrig,
        shippingCost: numShipping,
        otherFee: numOtherFee,
        subtotalAfterShipping: numAfterShip,
        discountAmount: numDiscount,
        invoiceItems: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    // Auto-sync into flowAssets based on category (3D Printer Part, Component Part, Tool, Packaging)
    if (txType === "expense") {
      await ensureFlowAssetsExtraColumns();
      const unitPrice = numQty > 0 ? (numOrig || numAmount) / numQty : numOrig || numAmount;
      const assetPayload = buildAssetInsertForCategory({
        workspaceId,
        userId,
        txId: newTxId,
        dateVal,
        category: body.category || "other",
        description: body.description,
        quantity: numQty,
        unitPrice,
        partCategory: body.partCategory,
        printerId: body.printerId,
        condition: body.condition,
        size: body.size,
        productLink: body.productLink,
        storeName: body.storeName,
      });
      if (assetPayload) {
        await db.insert(schema.flowAssets).values(assetPayload);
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
