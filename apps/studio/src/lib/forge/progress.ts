import { db, schema } from "@gooos/db";
import { and, eq } from "drizzle-orm";

export async function recalculateProjectProgress(workspaceId: string, projectId: string) {
  const projectTasks = await db
    .select()
    .from(schema.forgeTasks)
    .where(
      and(
        eq(schema.forgeTasks.workspaceId, workspaceId),
        eq(schema.forgeTasks.projectId, projectId)
      )
    );

  const activeScope = projectTasks.filter((t) => t.status !== "cancelled");
  const progress =
    activeScope.length === 0
      ? 0
      : Math.round(
          (activeScope.filter((t) => t.status === "done").length / activeScope.length) * 100
        );

  const nextActionTask = projectTasks.find(
    (t) => t.isNextAction && t.status !== "done" && t.status !== "cancelled"
  );

  await db
    .update(schema.forgeProjects)
    .set({
      progress,
      ...(nextActionTask
        ? { nextActionTaskId: nextActionTask.id, nextActionText: nextActionTask.title }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.forgeProjects.id, projectId));
}

export const MAX_ACTIVE_PROJECTS = 2;

export async function countActiveProjects(
  workspaceId: string,
  excludeProjectId?: string
): Promise<number> {
  const active = await db
    .select({ id: schema.forgeProjects.id })
    .from(schema.forgeProjects)
    .where(
      and(
        eq(schema.forgeProjects.workspaceId, workspaceId),
        eq(schema.forgeProjects.status, "active")
      )
    );
  return excludeProjectId
    ? active.filter((p) => p.id !== excludeProjectId).length
    : active.length;
}

export async function generateNextProjectCode(workspaceId: string): Promise<string> {
  const existing = await db
    .select({ code: schema.forgeProjects.code })
    .from(schema.forgeProjects)
    .where(eq(schema.forgeProjects.workspaceId, workspaceId));

  let maxNum = 0;
  for (const row of existing) {
    const match = row.code?.match(/^GF-(\d+)$/i);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }
  return `GF-${String(maxNum + 1).padStart(3, "0")}`;
}
