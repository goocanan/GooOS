import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { ForgeProjectTemplate, PROJECT_TEMPLATE_META } from "@/lib/forge/types";
import { recordForgeAudit } from "@/lib/forge/audit";
import { countActiveProjects, generateNextProjectCode, MAX_ACTIVE_PROJECTS } from "@/lib/forge/progress";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, data: [] });
    }

    const rows = ctx.isDemo
      ? buildStarterSeedForWorkspace("ws_demo", "demo_user").projects
      : await db
          .select()
          .from(schema.forgeProjects)
          .where(eq(schema.forgeProjects.workspaceId, ctx.workspaceId))
          .orderBy(desc(schema.forgeProjects.updatedAt));

    return NextResponse.json({ success: true, data: rows });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ success: false, error: "Nama proyek wajib diisi." }, { status: 400 });
    }

    const template = (body.template || "custom") as ForgeProjectTemplate;
    const templateMeta = PROJECT_TEMPLATE_META[template] || PROJECT_TEMPLATE_META.custom;
    const projectId = `proj_${crypto.randomUUID().slice(0, 10)}`;
    const code = body.code || (await generateNextProjectCode(ctx.workspaceId));
    const now = new Date();

    const requestedStatus = body.status || "planning";
    let finalStatus = requestedStatus;
    let statusNotice: string | undefined;
    if (requestedStatus === "active") {
      const activeCount = await countActiveProjects(ctx.workspaceId);
      if (activeCount >= MAX_ACTIVE_PROJECTS) {
        finalStatus = "planning";
        statusNotice = `Batas maksimal ${MAX_ACTIVE_PROJECTS} proyek aktif tercapai. Proyek baru disimpan dengan status 'planning'.`;
      }
    }

    const [created] = await db
      .insert(schema.forgeProjects)
      .values({
        id: projectId,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        code,
        name,
        description: body.description || null,
        objectives: body.objectives || null,
        scope: body.scope || templateMeta.defaultScope,
        status: finalStatus,
        priority: body.priority || "medium",
        template,
        originalIdeaId: body.originalIdeaId || null,
        nextActionText: body.nextActionText || "Definisikan langkah kerja awal (Next Action)",
        progress: 0,
        startDate: body.startDate ? new Date(body.startDate) : now,
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        currency: body.currency || "IDR",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const milestones = templateMeta.defaultMilestones.map((title, idx) => ({
      id: `ms_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      projectId,
      title,
      status: idx === 0 ? "in_progress" : "pending",
      sortOrder: idx,
    }));
    if (milestones.length > 0) {
      await db.insert(schema.forgeProjectMilestones).values(milestones);
    }

    await db.insert(schema.forgeGraphNodes).values({
      id: `gn_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      nodeType: "project",
      entityId: projectId,
      label: `Project: ${name.slice(0, 48)}`,
      summary: body.description || null,
      groupName: templateMeta.label,
      color: "#10b981",
      posX: 280 + Math.round(Math.random() * 340),
      posY: 160 + Math.round(Math.random() * 240),
      createdBy: ctx.userId,
    });

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "project",
      entityId: projectId,
      action: "create",
      summary: `Membuat proyek baru ${code}: '${name}' (template: ${templateMeta.label})`,
    });

    return NextResponse.json(
      { success: true, data: created, milestones, ...(statusNotice ? { notice: statusNotice } : {}) },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
