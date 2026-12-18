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
  if (activeScope.length === 0) return;

  const doneCount = activeScope.filter((t) => t.status === "done").length;
  const progress = Math.round((doneCount / activeScope.length) * 100);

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
