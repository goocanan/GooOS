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

export async function resolveForgeReadContext(
  req: NextRequest
): Promise<ForgeApiContext | { anonymous: true } | { errorResponse: NextResponse }> {
  await ensureForgeTables();
  const access = await getUserAccess(req);

  if (access.isDemo) {
    return {
      access,
      workspaceId: "ws_demo",
      userId: access.userId || "demo_user",
      isDemo: true,
    };
  }

  if (isAnonymous(access)) {
    return { anonymous: true };
  }

  if (!access.workspaceId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Akses Ditolak: Akun Anda belum memiliki keanggotaan workspace." },
        { status: 403 }
      ),
    };
  }

  if (!access.isOwner) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Akses Ditolak: Hanya Owner atau Admin yang dapat mengakses Forge." },
        { status: 403 }
      ),
    };
  }

  const workspaceId = access.workspaceId;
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

  if (!access.workspaceId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Akses Ditolak: Akun Anda belum memiliki keanggotaan workspace." },
        { status: 403 }
      ),
    };
  }

  if (!access.isOwner) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "Akses Ditolak: Hanya Owner atau Admin yang dapat mengubah data Forge." },
        { status: 403 }
      ),
    };
  }

  const workspaceId = access.workspaceId;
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
