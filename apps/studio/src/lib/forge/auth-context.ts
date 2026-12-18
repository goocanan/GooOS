import { NextRequest, NextResponse } from "next/server";
import { getUserAccess, isAnonymous, UserAccessInfo } from "@/lib/access-guard";
import { blockIfDemo } from "@/lib/demo-guard";
import { ensureForgeWorkspaceSeeded, ensureForgeTables } from "./ensure-forge-tables";

export interface ForgeApiContext {
  access: UserAccessInfo;
  workspaceId: string;
  userId: string;
  isDemo: boolean;
}

const DEFAULT_FALLBACK_WORKSPACE = "ws_3817e3eb6c344c4da519";

export async function resolveForgeReadContext(
  req: NextRequest
): Promise<ForgeApiContext | { anonymous: true }> {
  await ensureForgeTables();
  const access = await getUserAccess(req);

  if (access.isDemo) {
    return {
      access,
      workspaceId: DEFAULT_FALLBACK_WORKSPACE,
      userId: access.userId || "demo_user",
      isDemo: true,
    };
  }

  if (isAnonymous(access)) {
    return { anonymous: true };
  }

  const workspaceId = access.workspaceId || DEFAULT_FALLBACK_WORKSPACE;
  const userId = access.userId!;

  await ensureForgeWorkspaceSeeded(workspaceId, userId);

  return {
    access,
    workspaceId,
    userId,
    isDemo: false,
  };
}

export async function resolveForgeWriteContext(
  req: NextRequest,
  actionType: "create" | "update" | "delete" = "create"
): Promise<{ ctx?: ForgeApiContext; errorResponse?: NextResponse }> {
  const demoBlock = await blockIfDemo(req, null, actionType);
  if (demoBlock) {
    return { errorResponse: demoBlock };
  }

  const access = await getUserAccess(req);
  if (isAnonymous(access)) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Silakan masuk ke akun GooOS terlebih dahulu." },
        { status: 401 }
      ),
    };
  }

  const workspaceId = access.workspaceId || DEFAULT_FALLBACK_WORKSPACE;
  const userId = access.userId!;
  await ensureForgeWorkspaceSeeded(workspaceId, userId);

  return {
    ctx: {
      access,
      workspaceId,
      userId,
      isDemo: false,
    },
  };
}
