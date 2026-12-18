import { db, schema } from "@gooos/db";
import crypto from "crypto";

export async function recordForgeAudit(params: {
  workspaceId: string;
  userId: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  reason?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
}) {
  try {
    await db.insert(schema.forgeAuditEvents).values({
      id: `aud_${crypto.randomUUID().slice(0, 12)}`,
      workspaceId: params.workspaceId,
      userId: params.userId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      summary: params.summary,
      reason: params.reason ?? null,
      beforeData: params.beforeData ?? null,
      afterData: params.afterData ?? null,
    });
  } catch (err) {
    console.warn("[recordForgeAudit] failed:", err);
  }
}

export async function pushForgeNotification(params: {
  workspaceId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
}) {
  try {
    await db.insert(schema.forgeNotifications).values({
      id: `notif_${crypto.randomUUID().slice(0, 12)}`,
      workspaceId: params.workspaceId,
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
      isRead: false,
    });
  } catch (err) {
    console.warn("[pushForgeNotification] failed:", err);
  }
}
