import { auth } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

/**
 * Require an authenticated session.
 * Returns the session or null if not authenticated.
 */
export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session;
}

/**
 * Get the workspace owned by the authenticated user.
 * Used for IDOR prevention: all data access must go through
 * a workspace that belongs to the current user.
 */
export async function requireWorkspace(userId: string) {
  const [workspace] = await db
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.ownerId, userId))
    .limit(1);
  return workspace ?? null;
}

/**
 * Helper that combines session + workspace fetch.
 * Returns { session, workspace } or throws a 401/404 response.
 */
export async function requireSessionAndWorkspace(): Promise<
  | { ok: true; userId: string; workspaceId: string; plan: "free" | "indie" | "pro" }
  | { ok: false; response: Response }
> {
  const session = await requireSession();
  if (!session) {
    return {
      ok: false,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const workspace = await requireWorkspace(session.user!.id!);
  if (!workspace) {
    return {
      ok: false,
      response: Response.json({ error: "Workspace not found" }, { status: 404 }),
    };
  }

  return {
    ok: true,
    userId: session.user!.id!,
    workspaceId: workspace.id,
    plan: workspace.plan,
  };
}
