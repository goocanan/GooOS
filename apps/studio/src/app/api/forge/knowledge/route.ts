import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, data: [], versions: [] });
    }

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").toLowerCase().trim();
    const scope = searchParams.get("scope");
    const docType = searchParams.get("docType");

    let docs = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").knowledgeDocs
      : await db
          .select()
          .from(schema.forgeKnowledgeDocs)
          .where(eq(schema.forgeKnowledgeDocs.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeKnowledgeDocs.updatedAt));

    const versions = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").knowledgeVersions
      : await db
          .select()
          .from(schema.forgeKnowledgeVersions)
          .where(eq(schema.forgeKnowledgeVersions.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeKnowledgeVersions.version));

    if (scope && scope !== "all") docs = docs.filter((d) => d.scope === scope);
    if (docType && docType !== "all") docs = docs.filter((d) => d.docType === docType);
    if (search) {
      docs = docs.filter(
        (d) =>
          d.title.toLowerCase().includes(search) ||
          (d.summary || "").toLowerCase().includes(search) ||
          d.content.toLowerCase().includes(search) ||
          (Array.isArray(d.tags) && d.tags.some((t) => t.toLowerCase().includes(search)))
      );
    }

    return NextResponse.json({ success: true, data: docs, versions });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ success: false, error: "Judul dokumen wajib diisi." }, { status: 400 });
    }

    const id = `doc_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();
    const content = body.content || "";
    const status = body.status || "draft";

    const [created] = await db
      .insert(schema.forgeKnowledgeDocs)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId: body.projectId || null,
        scope: body.scope || "project",
        docType: body.docType || "markdown",
        title,
        summary: body.summary || null,
        content,
        tags: Array.isArray(body.tags) ? body.tags : [],
        externalUrl: body.externalUrl || null,
        fileRefs: Array.isArray(body.fileRefs) ? body.fileRefs : [],
        status,
        version: 1,
        changeReason: body.changeReason || "Initial version",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await db.insert(schema.forgeKnowledgeVersions).values({
      id: `kver_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      documentId: id,
      version: 1,
      title,
      content,
      status,
      changeReason: body.changeReason || "Initial version",
      changedBy: ctx.userId,
    });

    await db.insert(schema.forgeGraphNodes).values({
      id: `gn_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      nodeType: "document",
      entityId: id,
      label: `Doc: ${title.slice(0, 48)}`,
      summary: body.summary || null,
      groupName: body.scope || "Knowledge",
      color: "#a855f7",
      posX: 460 + Math.round(Math.random() * 240),
      posY: 160 + Math.round(Math.random() * 260),
      createdBy: ctx.userId,
    });

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "knowledge",
      entityId: id,
      action: "create",
      summary: `Membuat dokumen knowledge '${title}'`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
