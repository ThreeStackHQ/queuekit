import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export type AuthResult =
  | { ok: true; userId: string; workspaceId: string }
  | { ok: false; response: ReturnType<typeof NextResponse.json> };

export async function requireAuth(): Promise<AuthResult> {
  const session = await auth();
  if (!session?.user?.id || !session.user.workspaceId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return {
    ok: true,
    userId: session.user.id,
    workspaceId: session.user.workspaceId,
  };
}
