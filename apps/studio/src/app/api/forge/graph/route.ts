import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, nodes: [], edges: [] });
    }

    if (ctx.isDemo) {
      const seed = buildStarterSeedForWorkspace("ws_demo", "demo_user");
      return NextResponse.json({ success: true, nodes: seed.graphNodes, edges: seed.graphEdges });
    }

    const [nodes, edges] = await Promise.all([
      db
        .select()
        .from(schema.forgeGraphNodes)
        .where(eq(schema.forgeGraphNodes.workspaceId, ctx.workspaceId)),
      db
        .select()
        .from(schema.forgeGraphEdges)
        .where(eq(schema.forgeGraphEdges.workspaceId, ctx.workspaceId)),
    ]);

    return NextResponse.json({ success: true, nodes, edges });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();

    if (body.kind === "edge") {
      if (!body.sourceNodeId || !body.targetNodeId) {
        return NextResponse.json(
          { success: false, error: "Source dan Target node wajib dipilih." },
          { status: 400 }
        );
      }
      const [edge] = await db
        .insert(schema.forgeGraphEdges)
        .values({
          id: `gedge_${crypto.randomUUID().slice(0, 10)}`,
          workspaceId: ctx.workspaceId,
          sourceNodeId: body.sourceNodeId,
          targetNodeId: body.targetNodeId,
          relationType: body.relationType || "related_to",
          label: body.label || body.relationType || "Related to",
          isDirectional: body.isDirectional !== false,
          createdBy: ctx.userId,
        })
        .returning();

      return NextResponse.json({ success: true, data: edge }, { status: 201 });
    }

    const label = typeof body.label === "string" ? body.label.trim() : "";
    if (!label) {
      return NextResponse.json({ success: false, error: "Label node wajib diisi." }, { status: 400 });
    }

    const [node] = await db
      .insert(schema.forgeGraphNodes)
      .values({
        id: `gn_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        nodeType: body.nodeType || "free_node",
        entityId: body.entityId || null,
        label,
        summary: body.summary || null,
        groupName: body.groupName || "Mind Map",
        color: body.color || "#94a3b8",
        posX: Number(body.posX) || 320,
        posY: Number(body.posY) || 220,
        metadata: body.metadata || {},
        createdBy: ctx.userId,
      })
      .returning();

    return NextResponse.json({ success: true, data: node }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    if (!body.id) return NextResponse.json({ success: false, error: "ID wajib" }, { status: 400 });

    const [updated] = await db
      .update(schema.forgeGraphNodes)
      .set({
        ...(body.posX !== undefined ? { posX: Number(body.posX) } : {}),
        ...(body.posY !== undefined ? { posY: Number(body.posY) } : {}),
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.summary !== undefined ? { summary: body.summary } : {}),
        ...(body.groupName !== undefined ? { groupName: body.groupName } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.forgeGraphNodes.id, body.id),
          eq(schema.forgeGraphNodes.workspaceId, ctx.workspaceId)
        )
      )
      .returning();

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "delete");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind") || "node";
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, error: "ID wajib" }, { status: 400 });

    if (kind === "edge") {
      await db
        .delete(schema.forgeGraphEdges)
        .where(
          and(
            eq(schema.forgeGraphEdges.id, id),
            eq(schema.forgeGraphEdges.workspaceId, ctx.workspaceId)
          )
        );
    } else {
      await db
        .delete(schema.forgeGraphNodes)
        .where(
          and(
            eq(schema.forgeGraphNodes.id, id),
            eq(schema.forgeGraphNodes.workspaceId, ctx.workspaceId)
          )
        );
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
