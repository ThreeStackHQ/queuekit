import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq, and } = await import("drizzle-orm");

    // IDOR: ensure the rule belongs to the authenticated user's workspace
    const [current] = await db
      .select({ id: schema.alertRules.id, enabled: schema.alertRules.enabled })
      .from(schema.alertRules)
      .where(
        and(
          eq(schema.alertRules.id, params.id),
          eq(schema.alertRules.workspaceId, auth.workspaceId)
        )
      )
      .limit(1);

    if (!current) {
      return Response.json({ error: "Alert rule not found" }, { status: 404 });
    }

    const [updated] = await db
      .update(schema.alertRules)
      .set({ enabled: !current.enabled })
      .where(eq(schema.alertRules.id, params.id))
      .returning();

    return Response.json(updated);
  } catch (err) {
    console.error("[alert-rules toggle] error:", err);
    return Response.json({ error: "Failed to toggle alert rule" }, { status: 500 });
  }
}
