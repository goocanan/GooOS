import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { eq, or } from "drizzle-orm";
import crypto from "crypto";
import { blockIfDemo } from "@/lib/demo-guard";
import { ensureFlowOrderExtraColumns } from "@/lib/flow/ensure-order-columns";
import { evaluateOrderStockReadiness, type AssetDeductionItem } from "@/lib/flow/order-parts";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const demoBlock = await blockIfDemo(req, undefined, "update");
  if (demoBlock) return demoBlock;

  try {
    await ensureFlowOrderExtraColumns();
    const { batchId } = await params;
    const body = await req.json();

    const batchOrders = await db
      .select()
      .from(schema.flowOrders)
      .where(eq(schema.flowOrders.batchId, batchId));

    if (batchOrders.length === 0) {
      return NextResponse.json(
        { success: false, error: "Batch tidak ditemukan" },
        { status: 404 }
      );
    }

    const newStatus = body.status;
    if (newStatus) {
      const firstOrder = batchOrders[0];
      const aggregatedDeductions = new Map<string, AssetDeductionItem & { orderNumbers: string[] }>();

      if ((newStatus === "shipped" || newStatus === "completed") && firstOrder) {
        const assets = await db
          .select()
          .from(schema.flowAssets)
          .where(
            or(
              eq(schema.flowAssets.workspaceId, firstOrder.workspaceId),
              eq(schema.flowAssets.userId, firstOrder.userId)
            )
          );

        for (const ord of batchOrders) {
          // Order yang sudah completed tidak perlu potong stok ulang
          if (ord.status === "completed") continue;
          const readiness = evaluateOrderStockReadiness(
            {
              quantity: ord.quantity,
              components: (ord as any).components,
              packaging: (ord as any).packaging,
            },
            assets as any
          );

          if (!readiness.isReadyToShipOrComplete) {
            const firstIssue = readiness.issues[0];
            return NextResponse.json(
              {
                success: false,
                error: `Order ${ord.orderNumber} (${ord.modelName}) belum siap (${readiness.unreadyCount} item stok part/packaging belum ready: ${firstIssue?.name || "-"}). Buka detail pesanan untuk memilih stok terlebih dahulu.`,
                orderId: ord.id,
                readiness,
              },
              { status: 400 }
            );
          }

          for (const ded of readiness.assetDeductions) {
            const prev = aggregatedDeductions.get(ded.assetId);
            if (prev) {
              prev.deductQty += ded.deductQty;
              if (!prev.orderNumbers.includes(ord.orderNumber)) {
                prev.orderNumbers.push(ord.orderNumber);
              }
            } else {
              aggregatedDeductions.set(ded.assetId, {
                ...ded,
                orderNumbers: [ord.orderNumber],
              });
            }
          }
        }

        // Validasi total kebutuhan stok gabungan seluruh batch
        for (const ded of aggregatedDeductions.values()) {
          if (ded.currentQty < ded.deductQty) {
            return NextResponse.json(
              {
                success: false,
                error: `Total stok "${ded.assetName}" tidak mencukupi untuk batch ini (butuh total ${ded.deductQty}, tersedia ${ded.currentQty}).`,
              },
              { status: 400 }
            );
          }
        }
      }

      const hasUncompletedOrders = batchOrders.some((o) => o.status !== "completed");

      await db.transaction(async (tx) => {
        await tx
          .update(schema.flowOrders)
          .set({
            status: newStatus,
            updatedAt: new Date(),
          })
          .where(eq(schema.flowOrders.batchId, batchId));

        if (newStatus === "completed" && hasUncompletedOrders && firstOrder) {
          for (const ded of aggregatedDeductions.values()) {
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
              workspaceId: firstOrder.workspaceId,
              inventoryId: ded.assetId,
              orderId: firstOrder.id,
              transactionType: ded.kind === "packaging" ? "packaging_usage" : "part_usage",
              weightChange: -ded.deductQty,
              notes: `Pemakaian ${ded.kind === "packaging" ? "Packaging" : "Part"} ${ded.assetName} (-${ded.deductQty}) untuk Batch ${batchId} (${ded.orderNumbers.join(", ")})`,
              referenceId: ded.assetId,
              createdAt: new Date(),
            });
          }

          const batchPrice = batchOrders.reduce((sum, o) => sum + (o.price || 0), 0);
          const totalIncome =
            body.totalIncome !== undefined ? Number(body.totalIncome) : batchPrice;

          await tx.insert(schema.flowTransactions).values({
            id: crypto.randomUUID(),
            workspaceId: firstOrder.workspaceId,
            userId: firstOrder.userId,
            type: "income",
            category: firstOrder.source || "direct",
            description: `Income from Batch ${batchId} (${batchOrders.length} models - ${firstOrder.clientName})`,
            amount: Math.ceil(totalIncome),
            date: new Date(),
            batchId: batchId,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      });
    }

    return NextResponse.json({
      success: true,
      message: `Status batch ${batchId} berhasil diperbarui`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
