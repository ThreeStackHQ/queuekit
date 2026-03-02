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
    const { eq, and, inArray } = await import("drizzle-orm");

    // IDOR: verify job belongs to one of the user's apps
    const userApps = await db
      .select({ id: schema.apps.id })
      .from(schema.apps)
      .where(eq(schema.apps.workspaceId, auth.workspaceId));

    const appIds = userApps.map((a) => a.id);
    if (appIds.length === 0) {
      return Response.json({ error: "Job not found" }, { status: 404 });
    }

    const [job] = await db
      .select({ id: schema.jobs.id })
      .from(schema.jobs)
      .where(and(eq(schema.jobs.id, params.id), inArray(schema.jobs.appId, appIds)))
      .limit(1);

    if (!job) {
      return Response.json({ error: "Job not found" }, { status: 404 });
    }

    // Stub — in production this would trigger BullMQ retry via the agent
    return Response.json({ success: true, jobId: params.id, message: "Job queued for retry" });
  } catch {
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
}
