import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq } from "drizzle-orm";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_TRANSACTIONS } from "@/lib/demo-data";
import { mapTxCategoryToAssetCategory } from "@/lib/flow/order-parts";
import {
  ensureFlowAssetsExtraColumns,
  ensureFlowInventoryExtraColumns,
} from "@/lib/flow/ensure-inventory-columns";
import {
  calculateInvoicePricingBreakdown,
  deriveInvoiceCategory,
  deriveInvoiceDescription,
} from "@/lib/flow/invoice-transactions";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const access = await getUserAccess(req);
    if (access.isDemo) {
      const demoTx = DEMO_TRANSACTIONS.find((t) => t.id === id);
      if (!demoTx) {
        return NextResponse.json(
          { success: false, error: "Transaksi tidak ditemukan" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        data: demoTx,
      });
    }

    if (isAnonymous(access)) {
      return NextResponse.json(
        { success: false, error: "Silakan masuk ke akun Anda terlebih dahulu." },
        { status: 401 }
      );
    }

    const rows = await db
      .select()
      .from(schema.flowTransactions)
      .where(eq(schema.flowTransactions.id, id))
      .limit(1);

    const tx = rows[0];
    if (!tx || (!access.isOwner && tx.userId !== access.userId)) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: tx,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const demoBlock = await blockIfDemo(req);
  if (demoBlock) return demoBlock;

  try {
    const { id } = await params;
    const body = await req.json();

    const updateData: Record<string, any> = {
      updatedAt: new Date(),
    };

    if (body.description !== undefined) updateData.description = body.description;
    if (body.category !== undefined) updateData.category = body.category;
    if (body.type !== undefined) updateData.type = body.type;
    if (body.amount !== undefined) updateData.amount = Number(body.amount);
    if (body.quantity !== undefined) updateData.quantity = Number(body.quantity);
    if (body.date !== undefined) updateData.date = new Date(body.date);
    if (body.colorHex !== undefined) updateData.colorHex = body.colorHex;
    if (body.materialType !== undefined) updateData.materialType = body.materialType;
    if (body.productLink !== undefined) updateData.productLink = body.productLink;
    if (body.size !== undefined) updateData.size = body.size;
    if (body.printerId !== undefined) updateData.printerId = body.printerId;
    if (body.partCategory !== undefined) updateData.partCategory = body.partCategory;
    if (body.orderId !== undefined) updateData.orderId = body.orderId;
    if (body.batchId !== undefined) updateData.batchId = body.batchId;
    if (body.invoiceNumber !== undefined) updateData.invoiceNumber = body.invoiceNumber;
    if (body.marketplaceSource !== undefined) updateData.marketplaceSource = body.marketplaceSource;
    if (body.storeName !== undefined) updateData.storeName = body.storeName;
    if (body.otherFee !== undefined) updateData.otherFee = Number(body.otherFee);

    const hasInvoiceItems =
      Array.isArray(body.invoiceItems) && body.invoiceItems.length > 0;
    let computedBreakdown: ReturnType<typeof calculateInvoicePricingBreakdown> | null = null;

    if (hasInvoiceItems) {
      computedBreakdown = calculateInvoicePricingBreakdown(
        body.invoiceItems,
        body.shippingCost,
        body.totalPaid ?? body.amount,
        body.otherFee ?? 0
      );
      updateData.amount = computedBreakdown.totalPaid;
      updateData.originalAmount = computedBreakdown.originalTotal;
      updateData.shippingCost = computedBreakdown.shippingCost;
      updateData.otherFee = computedBreakdown.otherFee;
      updateData.subtotalAfterShipping = computedBreakdown.subtotalAfterShipping;
      updateData.discountAmount = computedBreakdown.discountTotal;
      updateData.invoiceItems = computedBreakdown.items;
      updateData.quantity = computedBreakdown.items.reduce(
        (sum, it) => sum + it.quantity,
        0
      );
      updateData.category = deriveInvoiceCategory(computedBreakdown.items);
      updateData.description = deriveInvoiceDescription(
        body.description,
        body.marketplaceSource,
        body.invoiceNumber,
        computedBreakdown.items,
        body.storeName
      );
    }

    await ensureFlowInventoryExtraColumns();
    await ensureFlowAssetsExtraColumns();

    const updated = await db.transaction(async (tx) => {
      const [prevRow] = await tx
        .select({ invoiceItems: schema.flowTransactions.invoiceItems })
        .from(schema.flowTransactions)
        .where(eq(schema.flowTransactions.id, id))
        .limit(1);
      const prevItems = Array.isArray(prevRow?.invoiceItems)
        ? (prevRow!.invoiceItems as any[])
        : [];

      const [row] = await tx
        .update(schema.flowTransactions)
        .set(updateData)
        .where(eq(schema.flowTransactions.id, id))
        .returning();

      if (!row) return null;

      if (computedBreakdown) {
        // Keep linked stock prices at ORIGINAL unitPrice when editing invoice items.
        // Qty stok bisa berisi akumulasi beberapa transaksi → update pakai delta qty item.
        for (const item of computedBreakdown.items) {
          if (item.assetId) {
            const nextAssetCat = mapTxCategoryToAssetCategory(item.category);
            const prevItem = prevItems.find(
              (p) =>
                p &&
                (p.assetId === item.assetId ||
                  (p.id && item.id && p.id === item.id))
            );
            const [assetRow] = await tx
              .select({ quantity: schema.flowAssets.quantity })
              .from(schema.flowAssets)
              .where(eq(schema.flowAssets.id, item.assetId))
              .limit(1);
            const currentQty = Number(assetRow?.quantity) || 0;
            const prevQty = prevItem ? Number(prevItem.quantity) : null;
            const nextQty =
              prevQty !== null && Number.isFinite(prevQty)
                ? Math.max(0, currentQty + (item.quantity - prevQty))
                : currentQty + item.quantity;
            const assetPatch: Record<string, any> = {
              name: item.description,
              price: item.unitPrice,
              quantity: nextQty,
              updatedAt: new Date(),
            };
            if (body.storeName !== undefined) {
              assetPatch.storeName = (body.storeName || "").trim() || null;
            }
            if (nextAssetCat) assetPatch.category = nextAssetCat;
            if (item.partCategory !== undefined) assetPatch.partCategory = item.partCategory;
            if (item.printerId !== undefined) assetPatch.printerId = item.printerId;
            if (item.size !== undefined) assetPatch.size = item.size;
            if (item.productLink !== undefined) assetPatch.productLink = item.productLink;

            await tx
              .update(schema.flowAssets)
              .set(assetPatch)
              .where(eq(schema.flowAssets.id, item.assetId));
          }
        }
        return row;
      }

      // Two-way sync: if category / partCategory / size / printerId changes on single-item transaction, sync linked inventory asset(s)
      const nextAssetCat =
        body.category !== undefined ? mapTxCategoryToAssetCategory(row.category) : null;
      const shouldSyncAsset =
        nextAssetCat !== null ||
        body.partCategory !== undefined ||
        body.printerId !== undefined ||
        body.size !== undefined;

      if (shouldSyncAsset) {
        const assetUpdate: Record<string, any> = { updatedAt: new Date() };
        if (nextAssetCat) assetUpdate.category = nextAssetCat;
        if (body.partCategory !== undefined) assetUpdate.partCategory = row.partCategory;
        if (body.printerId !== undefined) assetUpdate.printerId = row.printerId;
        if (body.size !== undefined) assetUpdate.size = row.size;

        if (Object.keys(assetUpdate).length > 1) {
          await tx
            .update(schema.flowAssets)
            .set(assetUpdate)
            .where(eq(schema.flowAssets.transactionId, id));
        }
      }

      return row;
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const demoBlock = await blockIfDemo(req);
  if (demoBlock) return demoBlock;

  try {
    const { id } = await params;

    const [deleted] = await db
      .delete(schema.flowTransactions)
      .where(eq(schema.flowTransactions.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan atau sudah dihapus" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: deleted,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
