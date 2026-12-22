import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@gooos/db";
import { and, desc, eq } from "drizzle-orm";
import crypto from "crypto";
import { resolveForgeReadContext, resolveForgeWriteContext } from "@/lib/forge/auth-context";
import { buildStarterSeedForWorkspace } from "@/lib/forge/demo-data";
import { generateForgeAiProposal } from "@/lib/forge/ai-engine";
import { ForgeAiCapability } from "@/lib/forge/types";
import { recordForgeAudit, pushForgeNotification } from "@/lib/forge/audit";
import { recalculateProjectProgress } from "@/lib/forge/progress";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ctx = await resolveForgeReadContext(req);
    if ("errorResponse" in ctx) return ctx.errorResponse;
    if ("anonymous" in ctx) {
      return NextResponse.json({ success: true, proposals: [], suggestions: [] });
    }

    if (ctx.isDemo) {
      const seed = buildStarterSeedForWorkspace("ws_demo", "demo_user");
      return NextResponse.json({
        success: true,
        proposals: seed.aiProposals,
        suggestions: seed.aiSuggestions,
      });
    }

    const [proposals, suggestions] = await Promise.all([
      db
        .select()
        .from(schema.forgeAiProposals)
        .where(eq(schema.forgeAiProposals.workspaceId, ctx.workspaceId))
        .orderBy(desc(schema.forgeAiProposals.createdAt)),
      db
        .select()
        .from(schema.forgeAiSuggestions)
        .where(eq(schema.forgeAiSuggestions.workspaceId, ctx.workspaceId))
        .orderBy(schema.forgeAiSuggestions.priority),
    ]);

    return NextResponse.json({ success: true, proposals, suggestions });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "create");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();

    // Suggestion state changes
    if (body.action === "suggestion_status" && body.suggestionId) {
      const nextStatus = body.status || "dismissed";
      const snoozedUntil =
        nextStatus === "snoozed" ? new Date(Date.now() + 24 * 3600_000) : null;

      const [updated] = await db
        .update(schema.forgeAiSuggestions)
        .set({ status: nextStatus, snoozedUntil })
        .where(
          and(
            eq(schema.forgeAiSuggestions.id, body.suggestionId),
            eq(schema.forgeAiSuggestions.workspaceId, ctx.workspaceId)
          )
        )
        .returning();

      return NextResponse.json({ success: true, data: updated });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ success: false, error: "Prompt AI wajib diisi." }, { status: 400 });
    }

    const contextType = body.contextType || "global";
    const contextId = body.contextId || null;
    const capability = (body.capability || "idea_assistant") as ForgeAiCapability;

    // Fetch active context object & relevant reusable knowledge (scoped inside GooForge only — PRD 5.8)
    let contextObject: Record<string, any> | null = null;
    if (contextId) {
      if (contextType === "idea") {
        const [idea] = await db
          .select()
          .from(schema.forgeIdeas)
          .where(and(eq(schema.forgeIdeas.id, contextId), eq(schema.forgeIdeas.workspaceId, ctx.workspaceId)))
          .limit(1);
        contextObject = idea || null;
      } else if (contextType === "project" || contextType === "bom") {
        const [proj] = await db
          .select()
          .from(schema.forgeProjects)
          .where(and(eq(schema.forgeProjects.id, contextId), eq(schema.forgeProjects.workspaceId, ctx.workspaceId)))
          .limit(1);
        contextObject = proj || null;
      } else if (contextType === "content") {
        const [cnt] = await db
          .select()
          .from(schema.forgeContentPieces)
          .where(and(eq(schema.forgeContentPieces.id, contextId), eq(schema.forgeContentPieces.workspaceId, ctx.workspaceId)))
          .limit(1);
        contextObject = cnt || null;
      }
    }

    const [prefs] = await db
      .select()
      .from(schema.forgePreferences)
      .where(eq(schema.forgePreferences.workspaceId, ctx.workspaceId))
      .limit(1);

    const knowledgeRows = await db
      .select({
        title: schema.forgeKnowledgeDocs.title,
        summary: schema.forgeKnowledgeDocs.summary,
      })
      .from(schema.forgeKnowledgeDocs)
      .where(eq(schema.forgeKnowledgeDocs.workspaceId, ctx.workspaceId))
      .limit(5);

    const draft = await generateForgeAiProposal({
      capability,
      prompt,
      contextType,
      contextId,
      contextObject,
      relatedKnowledge: knowledgeRows,
      localAiEndpoint: prefs?.localAiEndpoint,
      enableLocalAi: prefs?.enableLocalAi ?? false,
      preferredModel: prefs?.aiPreferredModel,
    });

    const id = `aiprop_${crypto.randomUUID().slice(0, 10)}`;
    const [created] = await db
      .insert(schema.forgeAiProposals)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        contextType,
        contextId,
        capability,
        prompt,
        title: draft.title,
        rationale: draft.rationale,
        assumptions: draft.assumptions,
        sources: draft.sources,
        proposedAction: draft.proposedAction,
        beforeData: draft.beforeData,
        payload: draft.payload,
        status: "pending",
      })
      .returning();

    await pushForgeNotification({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      type: "ai",
      title: "Draft AI Siap Ditinjau",
      message: `${draft.title} menunggu Preview & Approval Anda.`,
      entityType: "ai_proposal",
      entityId: id,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { ctx, errorResponse } = await resolveForgeWriteContext(req, "update");
  if (errorResponse || !ctx) return errorResponse!;

  try {
    const body = await req.json();
    const proposalId = body.id;
    const decision = body.decision as "approve" | "reject" | "edit";

    if (!proposalId || !decision) {
      return NextResponse.json({ success: false, error: "ID proposal & keputusan wajib diisi." }, { status: 400 });
    }

    const [proposal] = await db
      .select()
      .from(schema.forgeAiProposals)
      .where(
        and(
          eq(schema.forgeAiProposals.id, proposalId),
          eq(schema.forgeAiProposals.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!proposal) {
      return NextResponse.json({ success: false, error: "Proposal AI tidak ditemukan." }, { status: 404 });
    }

    if (proposal.status !== "pending") {
      return NextResponse.json(
        { success: false, error: `Proposal AI ini sudah berstatus '${proposal.status}' dan tidak dapat diproses ulang.` },
        { status: 409 }
      );
    }

    if (decision === "reject") {
      const [rejected] = await db
        .update(schema.forgeAiProposals)
        .set({
          status: "rejected",
          reviewedBy: ctx.userId,
          reviewedAt: new Date(),
        })
        .where(eq(schema.forgeAiProposals.id, proposalId))
        .returning();

      await recordForgeAudit({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entityType: "ai_proposal",
        entityId: proposalId,
        action: "reject_ai_proposal",
        summary: `Menolak proposal AI '${proposal.title}' (tidak ada perubahan diterapkan)`,
      });

      return NextResponse.json({ success: true, data: rejected });
    }

    const editedPayload = body.payload || proposal.payload;
    const editedTitle = body.title || proposal.title;

    if (decision === "edit") {
      const [edited] = await db
        .update(schema.forgeAiProposals)
        .set({
          title: editedTitle,
          payload: editedPayload,
        })
        .where(eq(schema.forgeAiProposals.id, proposalId))
        .returning();
      return NextResponse.json({ success: true, data: edited });
    }

    // decision === "approve" -> Apply editedPayload safely!
    const now = new Date();
    const action = proposal.proposedAction;

    if (action === "create_tasks" && Array.isArray(editedPayload.tasks)) {
      const targetProjId = editedPayload.projectId || proposal.contextId || null;
      for (const t of editedPayload.tasks) {
        if (!t.title) continue;
        if (t.isNextAction && targetProjId) {
          await db
            .update(schema.forgeTasks)
            .set({ isNextAction: false })
            .where(eq(schema.forgeTasks.projectId, targetProjId));
        }
        await db.insert(schema.forgeTasks).values({
          id: `task_${crypto.randomUUID().slice(0, 10)}`,
          workspaceId: ctx.workspaceId,
          ownerId: ctx.userId,
          createdBy: ctx.userId,
          updatedBy: ctx.userId,
          projectId: targetProjId,
          title: t.title,
          description: t.description || null,
          status: t.status || "todo",
          priority: t.priority || "medium",
          estimatedMinutes: Number(t.estimatedMinutes) || 60,
          isNextAction: Boolean(t.isNextAction) && t.status !== "done" && t.status !== "cancelled",
        });
      }
      if (targetProjId) {
        await recalculateProjectProgress(ctx.workspaceId, targetProjId);
      }
    } else if (action === "create_bom_items" && Array.isArray(editedPayload.items)) {
      let targetProjId = editedPayload.projectId || proposal.contextId;
      if (!targetProjId) {
        const [firstProj] = await db
          .select({ id: schema.forgeProjects.id })
          .from(schema.forgeProjects)
          .where(eq(schema.forgeProjects.workspaceId, ctx.workspaceId))
          .limit(1);
        targetProjId = firstProj?.id;
      }
      if (targetProjId) {
        for (const item of editedPayload.items) {
          await db.insert(schema.forgeBomItems).values({
            id: `bom_${crypto.randomUUID().slice(0, 10)}`,
            workspaceId: ctx.workspaceId,
            projectId: targetProjId,
            customName: item.customName || "Komponen AI Draft",
            itemType: "component",
            unit: item.unit || "pcs",
            requiredQty: Number(item.requiredQty) || 1,
            estimatedUnitPrice: Number(item.estimatedUnitPrice) || 0,
            notes: item.notes || "Ditambahkan melalui AI BOM Assistant",
            createdBy: ctx.userId,
          });
        }
      }
    } else if (action === "update_idea" && (editedPayload.ideaId || proposal.contextId)) {
      const targetIdeaId = editedPayload.ideaId || proposal.contextId!;
      await db
        .update(schema.forgeIdeas)
        .set({
          ...(editedPayload.status ? { status: editedPayload.status } : {}),
          ...(editedPayload.problemStatement ? { problemStatement: editedPayload.problemStatement } : {}),
          ...(editedPayload.proposedSolution ? { proposedSolution: editedPayload.proposedSolution } : {}),
          ...(Array.isArray(editedPayload.features) ? { features: editedPayload.features } : {}),
          ...(Array.isArray(editedPayload.risks) ? { risks: editedPayload.risks } : {}),
          updatedBy: ctx.userId,
          updatedAt: now,
        })
        .where(eq(schema.forgeIdeas.id, targetIdeaId));
    } else if (action === "create_experiment") {
      await db.insert(schema.forgeExperiments).values({
        id: `exp_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        projectId: editedPayload.projectId || null,
        ideaId: editedPayload.ideaId || null,
        title: editedPayload.title || editedTitle,
        hypothesis: editedPayload.hypothesis || null,
        setupNotes: editedPayload.setupNotes || null,
        expectedOutcome: editedPayload.expectedOutcome || null,
        variables: Array.isArray(editedPayload.variables) ? editedPayload.variables : [],
        status: "planned",
      });
    } else if (action === "create_knowledge_doc") {
      const docId = `doc_${crypto.randomUUID().slice(0, 10)}`;
      await db.insert(schema.forgeKnowledgeDocs).values({
        id: docId,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId: editedPayload.projectId || null,
        scope: editedPayload.scope || "reusable",
        docType: editedPayload.docType || "research",
        title: editedPayload.title || editedTitle,
        summary: editedPayload.summary || null,
        content: editedPayload.content || "",
        tags: Array.isArray(editedPayload.tags) ? editedPayload.tags : ["ai"],
        status: "draft",
        version: 1,
        changeReason: "Approved from AI Copilot proposal",
      });
    } else if (action === "create_content_brief") {
      await db.insert(schema.forgeContentPieces).values({
        id: `cnt_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        ownerId: ctx.userId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
        projectId: editedPayload.projectId || null,
        title: editedPayload.title || editedTitle,
        objective: editedPayload.objective || null,
        targetAudience: editedPayload.targetAudience || null,
        angle: editedPayload.angle || null,
        hook: editedPayload.hook || null,
        script: editedPayload.script || null,
        shotList: Array.isArray(editedPayload.shotList) ? editedPayload.shotList : [],
        platform: editedPayload.platform || "youtube",
        format: editedPayload.format || "YouTube Long Form",
        status: "script",
      });
    } else if (action === "suggest_graph_links" && editedPayload.newNodeLabel) {
      await db.insert(schema.forgeGraphNodes).values({
        id: `gn_${crypto.randomUUID().slice(0, 10)}`,
        workspaceId: ctx.workspaceId,
        nodeType: editedPayload.newNodeType || "reference",
        label: editedPayload.newNodeLabel,
        summary: editedPayload.notes || null,
        groupName: "AI Mapped",
        color: "#06b6d4",
        posX: 420,
        posY: 300,
        createdBy: ctx.userId,
      });
    }

    const [approved] = await db
      .update(schema.forgeAiProposals)
      .set({
        title: editedTitle,
        payload: editedPayload,
        status: "applied",
        reviewedBy: ctx.userId,
        reviewedAt: now,
      })
      .where(eq(schema.forgeAiProposals.id, proposalId))
      .returning();

    await recordForgeAudit({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      entityType: "ai_proposal",
      entityId: proposalId,
      action: "approve_and_apply",
      summary: `Menyetujui & menerapkan proposal AI '${editedTitle}' (${action})`,
      beforeData: proposal.beforeData,
      afterData: editedPayload,
    });

    return NextResponse.json({ success: true, data: approved });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
