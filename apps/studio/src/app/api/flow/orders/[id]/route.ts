import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq, or } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";
import { DEMO_ORDERS } from "@/lib/demo-data";
import { ensureFlowOrderExtraColumns } from "@/lib/flow/ensure-order-columns";
import {
  evaluateOrderStockReadiness,
  normalizeOrderComponents,
  normalizeOrderPackaging,
} from "@/lib/flow/order-parts";
import { normalizeOrderDate } from "@/lib/flow/order-date";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const access = await getUserAccess(req);
    if (access.isDemo) {
      const demoOrd = DEMO_ORDERS.find((o) => o.id === id);
      if (!demoOrd) {
        return NextResponse.json(
          { success: false, error: "Pesanan tidak ditemukan" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        data: demoOrd,
      });
    }

    if (isAnonymous(access)) {
      return NextResponse.json(
        { success: false, error: "Silakan masuk ke akun Anda terlebih dahulu." },
        { status: 401 }
      );
    }

    await ensureFlowOrderExtraColumns();

    const orders = await db
      .select()
      .from(schema.flowOrders)
      .where(eq(schema.flowOrders.id, id))
      .limit(1);

    const order = orders[0];
    if (!order || (!access.isOwner && order.userId !== access.userId)) {
      return NextResponse.json(
        { success: false, error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }
    const items = await db
      .select()
      .from(schema.flowOrderItems)
      .where(eq(schema.flowOrderItems.orderId, id));

    return NextResponse.json({
      success: true,
      data: {
        ...order,
        items,
      },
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
  try {
    const { id } = await params;
    await ensureFlowOrderExtraColumns();

    const existingOrders = await db
      .select()
      .from(schema.flowOrders)
      .where(eq(schema.flowOrders.id, id))
      .limit(1);

    const existing = existingOrders[0];
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    const block = await blockIfDemo(req, undefined, "update", existing.userId);
    if (block) return block;

    const body = await req.json();

    const updateData: Record<string, any> = {
      updatedAt: new Date(),
    };

    if (body.status !== undefined) updateData.status = body.status;
    if (body.progress !== undefined) updateData.progress = Number(body.progress);
    if (body.price !== undefined) updateData.price = Number(body.price);
    if (body.modelName !== undefined) updateData.modelName = body.modelName;
    if (body.sku !== undefined) updateData.sku = body.sku ? String(body.sku).trim() : null;
    if (body.clientName !== undefined) updateData.clientName = body.clientName;
    if (body.source !== undefined) updateData.source = body.source;
    if (body.materialType !== undefined) updateData.materialType = body.materialType;
    if (body.materialColor !== undefined) updateData.materialColor = body.materialColor;
    if (body.quantity !== undefined) updateData.quantity = Number(body.quantity);
    if (body.qtyPart !== undefined) updateData.qtyPart = Number(body.qtyPart);
    if (body.infill !== undefined) updateData.infill = String(body.infill);
    if (body.layerHeight !== undefined) updateData.layerHeight = String(body.layerHeight);
    if (body.weight !== undefined) updateData.weight = Number(body.weight);
    if (body.time !== undefined) updateData.time = Number(body.time);
    if (body.dueDate !== undefined) updateData.dueDate = body.dueDate ? String(body.dueDate) : null;
    // Tanggal order masuk: bisa dikoreksi manual; null = kembali pakai tanggal pembuatan
    if (body.orderDate !== undefined) updateData.orderDate = normalizeOrderDate(body.orderDate);
    if (body.modelImageUrl !== undefined) updateData.modelImageUrl = body.modelImageUrl;
    if (body.components !== undefined) updateData.components = normalizeOrderComponents(body.components);
    if (body.packaging !== undefined) updateData.packaging = normalizeOrderPackaging(body.packaging);

    const nextStatus = body.status !== undefined ? body.status : existing.status;
    const isCompletingNow = nextStatus === "completed" && existing.status !== "completed";
    const needsReadinessGate = nextStatus === "shipped" || isCompletingNow;

    let readinessResult: ReturnType<typeof evaluateOrderStockReadiness> | null = null;
    if (needsReadinessGate) {
      const nextQuantity =
        updateData.quantity !== undefined ? Number(updateData.quantity) : existing.quantity;
      const nextComponents =
        updateData.components !== undefined
          ? updateData.components
          : (existing as any).components;
      const nextPackaging =
        updateData.packaging !== undefined
          ? updateData.packaging
          : (existing as any).packaging;

      const assets = await db
        .select()
        .from(schema.flowAssets)
        .where(
          or(
            eq(schema.flowAssets.workspaceId, existing.workspaceId),
            eq(schema.flowAssets.userId, existing.userId)
          )
        );

      readinessResult = evaluateOrderStockReadiness(
        {
          quantity: nextQuantity,
          components: nextComponents,
          packaging: nextPackaging,
        },
        assets as any
      );

      if (!readinessResult.isReadyToShipOrComplete) {
        const firstIssue = readinessResult.issues[0];
        return NextResponse.json(
          {
            success: false,
            error: `Stok part komponen / packaging belum ready (${readinessResult.unreadyCount} item: ${firstIssue?.name || "-"} — ${firstIssue?.reason || "Belum dipilih dari stok"}). Silakan pilih semua dari stok terlebih dahulu di detail pesanan.`,
            readiness: readinessResult,
          },
          { status: 400 }
        );
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.flowOrders)
        .set(updateData)
        .where(eq(schema.flowOrders.id, id));

      // Otomatis potong stok part & packaging + catat transaksi income jika selesai (completed)
      if (isCompletingNow) {
        if (readinessResult) {
          for (const ded of readinessResult.assetDeductions) {
            const [freshAsset] = await tx
              .select()
              .from(schema.flowAssets)
              .where(eq(schema.flowAssets.id, ded.assetId))
              .limit(1);

            const currentQty = Math.max(0, Number(freshAsset?.quantity ?? ded.currentQty ?? 0));
            const nextQty = Math.max(0, currentQty - ded.deductQty);

            await tx
              .update(schema.flowAssets)
              .set({ quantity: nextQty, updatedAt: new Date() })
              .where(eq(schema.flowAssets.id, ded.assetId));

            await tx.insert(schema.flowInventoryTransactions).values({
              id: crypto.randomUUID(),
              workspaceId: existing.workspaceId,
              inventoryId: ded.assetId,
              orderId: existing.id,
              transactionType: ded.kind === "packaging" ? "packaging_usage" : "part_usage",
              weightChange: -ded.deductQty,
              notes: `Pemakaian ${ded.kind === "packaging" ? "Packaging" : "Part"} ${ded.assetName} (-${ded.deductQty}) untuk Order #${existing.orderNumber}`,
              referenceId: ded.assetId,
              createdAt: new Date(),
            });
          }
        }

        const incomeAmount =
          body.income !== undefined ? Number(body.income) : existing.price;

        await tx.insert(schema.flowTransactions).values({
          id: crypto.randomUUID(),
          workspaceId: existing.workspaceId,
          userId: existing.userId,
          type: "income",
          category: existing.source || "direct",
          description: `Income from Order #${existing.orderNumber} (${existing.modelName})`,
          amount: Math.ceil(incomeAmount),
          date: new Date(),
          orderId: existing.id,
          batchId: existing.batchId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    });

    const updated = await db
      .select()
      .from(schema.flowOrders)
      .where(eq(schema.flowOrders.id, id))
      .limit(1);

    const firstUpdated = updated[0];
    return NextResponse.json({
      success: true,
      data: firstUpdated || null,
      message: "Pesanan berhasil diperbarui",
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
  try {
    const { id } = await params;
    await ensureFlowOrderExtraColumns();

    const existingOrders = await db
      .select()
      .from(schema.flowOrders)
      .where(eq(schema.flowOrders.id, id))
      .limit(1);

    const existing = existingOrders[0];
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Pesanan tidak ditemukan" },
        { status: 404 }
      );
    }

    const block = await blockIfDemo(req, undefined, "delete", existing.userId);
    if (block) return block;

    // Delete linked items first
    await db
      .delete(schema.flowOrderItems)
      .where(eq(schema.flowOrderItems.orderId, id));

    // Delete the order
    await db
      .delete(schema.flowOrders)
      .where(eq(schema.flowOrders.id, id));

    return NextResponse.json({
      success: true,
      message: "Pesanan berhasil dihapus",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
