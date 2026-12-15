import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq } from "drizzle-orm";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { mapAssetCategoryToTxCategory } from "@/lib/flow/order-parts";
import { ensureFlowAssetsExtraColumns } from "@/lib/flow/ensure-inventory-columns";
import { deriveInvoiceCategory } from "@/lib/flow/invoice-transactions";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const access = await getUserAccess(req);
    if (isAnonymous(access)) {
      return NextResponse.json(
        { success: false, error: "Silakan masuk ke akun Anda terlebih dahulu." },
        { status: 401 }
      );
    }

    const rows = await db
      .select()
      .from(schema.flowAssets)
      .where(eq(schema.flowAssets.id, id))
      .limit(1);

    const asset = rows[0];
    if (!asset || (!access.isOwner && asset.userId !== access.userId)) {
      return NextResponse.json(
        { success: false, error: "Aset tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: asset,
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
  const demoBlock = await blockIfDemo(req, undefined, "update");
  if (demoBlock) return demoBlock;

  try {
    const { id } = await params;
    const body = await req.json();

    await ensureFlowAssetsExtraColumns();

    const updateData: Record<string, any> = {
      updatedAt: new Date(),
    };

    if (body.name !== undefined) updateData.name = body.name;
    if (body.category !== undefined) updateData.category = body.category;
    if (body.partCategory !== undefined) updateData.partCategory = body.partCategory;
    if (body.printerId !== undefined) updateData.printerId = body.printerId;
    if (body.condition !== undefined) updateData.condition = body.condition;
    if (body.quantity !== undefined) updateData.quantity = Number(body.quantity);
    if (body.price !== undefined) updateData.price = Number(body.price);
    if (body.purchaseDate !== undefined) updateData.purchaseDate = body.purchaseDate ? new Date(body.purchaseDate) : null;
    if (body.notes !== undefined) updateData.notes = body.notes;
    if (body.productLink !== undefined) updateData.productLink = body.productLink;
    if (body.size !== undefined) updateData.size = body.size;
    if (body.storeName !== undefined) {
      updateData.storeName = (body.storeName || "").trim() || null;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(schema.flowAssets)
        .set(updateData)
        .where(eq(schema.flowAssets.id, id))
        .returning();

      if (!row) return null;

      // Sync category, partCategory, printerId, size, and name to linked transaction (if any)
      const shouldSyncTx =
        row.transactionId &&
        body.syncTransaction !== false &&
        (body.category !== undefined ||
          body.partCategory !== undefined ||
          body.printerId !== undefined ||
          body.size !== undefined ||
          body.name !== undefined);

      if (shouldSyncTx && row.transactionId) {
        const [linkedTx] = await tx
          .select()
          .from(schema.flowTransactions)
          .where(eq(schema.flowTransactions.id, row.transactionId))
          .limit(1);

        const nextTxCategory =
          body.category !== undefined ||
          body.partCategory !== undefined ||
          body.printerId !== undefined
            ? mapAssetCategoryToTxCategory(
                row.category,
                row.partCategory,
                row.printerId
              )
            : undefined;

        const existingItems = Array.isArray(linkedTx?.invoiceItems)
          ? (linkedTx.invoiceItems as any[])
          : [];

        if (existingItems.length > 0) {
          const updatedItems = existingItems.map((it) => {
            if (it?.assetId !== row.id) return it;
            return {
              ...it,
              category: nextTxCategory ?? it.category,
              partCategory:
                body.partCategory !== undefined ? row.partCategory : it.partCategory,
              printerId: body.printerId !== undefined ? row.printerId : it.printerId,
              size: body.size !== undefined ? row.size : it.size,
              description:
                body.name !== undefined
                  ? row.name + (row.size ? ` (${row.size})` : "")
                  : it.description,
            };
          });

          const txUpdate: Record<string, any> = {
            invoiceItems: updatedItems,
            category: deriveInvoiceCategory(updatedItems),
            updatedAt: new Date(),
          };

          if (updatedItems.length === 1) {
            if (body.partCategory !== undefined) txUpdate.partCategory = row.partCategory;
            if (body.printerId !== undefined) txUpdate.printerId = row.printerId;
            if (body.size !== undefined) txUpdate.size = row.size;
            if (body.name !== undefined) {
              txUpdate.description = row.name + (row.size ? ` (${row.size})` : "");
            }
          }

          await tx
            .update(schema.flowTransactions)
            .set(txUpdate)
            .where(eq(schema.flowTransactions.id, row.transactionId));
        } else {
          const txUpdate: Record<string, any> = { updatedAt: new Date() };
          if (nextTxCategory) txUpdate.category = nextTxCategory;
          if (body.partCategory !== undefined) txUpdate.partCategory = row.partCategory;
          if (body.printerId !== undefined) txUpdate.printerId = row.printerId;
          if (body.size !== undefined) txUpdate.size = row.size;
          if (body.name !== undefined) {
            txUpdate.description = row.name + (row.size ? ` (${row.size})` : "");
          }

          await tx
            .update(schema.flowTransactions)
            .set(txUpdate)
            .where(eq(schema.flowTransactions.id, row.transactionId));
        }
      }

      return row;
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Aset tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updated,
      syncedTransactionId: updated.transactionId || null,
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
  const demoBlock = await blockIfDemo(req, undefined, "delete");
  if (demoBlock) return demoBlock;

  try {
    const { id } = await params;
    const [deleted] = await db
      .delete(schema.flowAssets)
      .where(eq(schema.flowAssets.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Aset tidak ditemukan" },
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
