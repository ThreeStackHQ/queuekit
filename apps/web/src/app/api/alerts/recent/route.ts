import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function GET() {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, inArray } = await import("drizzle-orm");

    // IDOR: scope to the user's workspace alert rules
    const workspaceRules = await db
      .select({ id: schema.alertRules.id })
      .from(schema.alertRules)
      .where(eq(schema.alertRules.workspaceId, auth.workspaceId));

    if (workspaceRules.length === 0) {
      return Response.json([]);
    }

    const ruleIds = workspaceRules.map((r) => r.id);

    const items = await db
      .select()
      .from(schema.alertHistory)
      .where(inArray(schema.alertHistory.ruleId, ruleIds))
      .orderBy(desc(schema.alertHistory.triggeredAt))
      .limit(5);

    return Response.json(items);
  } catch {
    return Response.json([]);
  }
}
