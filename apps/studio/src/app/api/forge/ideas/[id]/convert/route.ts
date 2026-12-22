import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { countActiveProjects, generateNextProjectCode, MAX_ACTIVE_PROJECTS } from "@/lib/forge/progress";
import { PROJECT_TEMPLATE_META, ForgeProjectTemplate } from "@/lib/forge/types";
import { recordForgeAudit } from "@/lib/forge/audit";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const { id } = await params;
    const body = await req.json();

    const [idea] = await db
      .select()
      .from(schema.forgeIdeas)
      .where(
        and(
          eq(schema.forgeIdeas.id, id),
          eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!idea) {
      return NextResponse.json({ success: false, error: "Ide tidak ditemukan." }, { status: 404 });
    }

    const template = (body.template || "custom") as ForgeProjectTemplate;
    const templateMeta = PROJECT_TEMPLATE_META[template] || PROJECT_TEMPLATE_META.custom;
    const projectId = `proj_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();

    const code = await generateNextProjectCode(ctx.workspaceId);

    const carriedDescription =
      body.includeDescription !== false
        ? body.projectDescription || idea.description || idea.rawInput || ""
        : body.projectDescription || "";

    const carriedObjectives =
      body.includeSolution !== false
        ? [idea.problemStatement ? `Problem: ${idea.problemStatement}` : "", idea.proposedSolution ? `Solution: ${idea.proposedSolution}` : ""]
            .filter(Boolean)
            .join("\n")
        : "";

    const requestedStatus = body.status || "active";
    let finalStatus = requestedStatus;
    let statusNotice: string | undefined;
    if (requestedStatus === "active") {
      const activeCount = await countActiveProjects(ctx.workspaceId);
      if (activeCount >= MAX_ACTIVE_PROJECTS) {
        finalStatus = "planning";
        statusNotice = `Batas maksimal ${MAX_ACTIVE_PROJECTS} proyek aktif tercapai. Proyek hasil konversi disimpan dengan status 'planning'.`;
      }
    }

    const [project] = await db
      .insert(schema.forgeProjects)
      .values({
        id: projectId,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        code,
        name: body.projectName || idea.title,
        description: carriedDescription,
        objectives: body.objectives || carriedObjectives || null,
        scope: body.scope || templateMeta.defaultScope,
        status: finalStatus,
        priority: body.priority || idea.priority || "medium",
        template,
        originalIdeaId: idea.id,
        nextActionText: body.initialNextAction || "Susun arsitektur awal & daftar komponen BOM",
        progress: 0,
        startDate: now,
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        currency: "IDR",
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!project) {
      return NextResponse.json({ success: false, error: "Gagal membuat proyek konversi." }, { status: 500 });
    }

    // Create default milestones from template
    const milestonesPayload = templateMeta.defaultMilestones.map((title, idx) => ({
      id: `ms_${crypto.randomUUID().slice(0, 10)}`,
      workspaceId: ctx.workspaceId,
      projectId,
      title,
      status: idx === 0 ? "in_progress" : "pending",
      sortOrder: idx,
    }));
    if (milestonesPayload.length > 0) {
      await db.insert(schema.forgeProjectMilestones).values(milestonesPayload);
    }

    // Create initial Next Action task so active project immediately satisfies >=90% Next Action rule
    const initialTaskId = `task_${crypto.randomUUID().slice(0, 10)}`;
    await db.insert(schema.forgeTasks).values({
      id: initialTaskId,
      workspaceId: ctx.workspaceId,
      ownerId: ctx.userId,
      createdBy: ctx.userId,
      updatedBy: ctx.userId,
      projectId,
      milestoneId: milestonesPayload[0]?.id || null,
      title: body.initialNextAction || `Rancang arsitektur awal & BOM untuk ${project.name}`,
      description:
        body.includeRisks !== false && Array.isArray(idea.risks) && idea.risks.length > 0
          ? `Risiko yang dibawa dari Ide:\n- ${idea.risks.join("\n- ")}`
          : null,
      status: "todo",
      priority: project.priority,
      isNextAction: true,
    });

    await db
      .update(schema.forgeProjects)
      .set({ nextActionTaskId: initialTaskId })
      .where(eq(schema.forgeProjects.id, projectId));

    // Optionally carry over references into Knowledge Library
    if (
      body.includeReferences !== false &&
      Array.isArray(idea.referencesList) &&
      idea.referencesList.length > 0
    ) {
      await db.insert(schema.forgeKnowledgeDocs).values({
        id: `doc_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId,
        scope: "project",
        docType: "reference",
        title: `Referensi Awal dari Ide: ${idea.title}`,
        summary: "Referensi & risiko yang dibawa saat konversi Ide menjadi Proyek.",
        content: idea.referencesList
          .map((ref) => `- [${ref.title}](${ref.url}) ${ref.note ? `— ${ref.note}` : ""}`)
          .join("\n"),
        tags: idea.tags || [],
        status: "draft",
        version: 1,
        changeReason: "Converted from Idea",
      });
    }

    // Update Idea status without deleting/duplicating without link
    const [updatedIdea] = await db
      .update(schema.forgeIdeas)
      .set({
        status: "converted",
        convertedProjectId: projectId,
        convertedAt: now,
        conversionNotes: body.conversionNotes || `Dikonversi menjadi ${code}`,
        updatedBy: ctx.userId,
        updatedAt: now,
      })
      .where(eq(schema.forgeIdeas.id, idea.id))
      .returning();

    // Link in Knowledge Graph
    const projNodeId = `gn_${crypto.randomUUID().slice(0, 10)}`;
    await db.insert(schema.forgeGraphNodes).values({
      id: projNodeId,
      workspaceId: ctx.workspaceId,
      nodeType: "project",
      entityId: projectId,
      label: `Project: ${project.name.slice(0, 48)}`,
      summary: project.description,
      groupName: templateMeta.label,
      color: "#10b981",
      posX: 340 + Math.round(Math.random() * 240),
      posY: 180 + Math.round(Math.random() * 240),
      createdBy: ctx.userId,
    });

    const ideaNodes = await db
      .select()
      .from(schema.forgeGraphNodes)
      .where(
        and(
          eq(schema.forgeGraphNodes.workspaceId, ctx.workspaceId),
          eq(schema.forgeGraphNodes.entityId, idea.id)
        )
      )
      .limit(1);

    if (ideaNodes[0]) {
      await db.insert(schema.forgeGraphEdges).values({
        id: `gedge_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        sourceNodeId: projNodeId,
        targetNodeId: ideaNodes[0].id,
        relationType: "derived_from",
        label: "Converted from",
        isDirectional: true,
        createdBy: ctx.userId,
      });
    }

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "idea",
      entityId: idea.id,
      action: "convert_to_project",
      summary: `Mengonversi ide '${idea.title}' menjadi proyek ${code} ('${project.name}')`,
      beforeData: { status: idea.status },
      afterData: { status: "converted", projectId },
    });

    return NextResponse.json(
      {
        success: true,
        ...(statusNotice ? { notice: statusNotice } : {}),
        data: {
          project: { ...project, nextActionTaskId: initialTaskId },
          idea: updatedIdea,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
