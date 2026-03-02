import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function GET(
  req: NextRequest,
  { params }: { params: { name: string } }
) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const appId = url.searchParams.get("appId");
  const queueName = decodeURIComponent(params.name);

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, and } = await import("drizzle-orm");

    // IDOR: if appId provided, verify it belongs to the user's workspace
    if (appId) {
      const [app] = await db
        .select({ id: schema.apps.id })
        .from(schema.apps)
        .where(and(eq(schema.apps.id, appId), eq(schema.apps.workspaceId, auth.workspaceId)))
        .limit(1);

      if (!app) {
        return Response.json({ error: "App not found" }, { status: 404 });
      }
    }

    const whereClause = appId
      ? and(eq(schema.queueSnapshots.queueName, queueName), eq(schema.queueSnapshots.appId, appId))
      : eq(schema.queueSnapshots.queueName, queueName);

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .where(whereClause)
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(48);

    const latest = snapshots[0];
    const history = snapshots.map((s) => ({
      time: s.capturedAt.toISOString(),
      jobsPerMin: Number(s.throughputPerMin),
    }));

    const jobs = await db
      .select()
      .from(schema.jobs)
      .where(
        appId
          ? and(eq(schema.jobs.queueName, queueName), eq(schema.jobs.appId, appId))
          : eq(schema.jobs.queueName, queueName)
      )
      .orderBy(desc(schema.jobs.createdAt))
      .limit(10);

    return Response.json({
      queueName,
      active: latest?.active ?? 0,
      waiting: latest?.waiting ?? 0,
      failed: latest?.failed ?? 0,
      completed: latest?.completed ?? 0,
      history,
      jobs,
    });
  } catch {
    return Response.json({ queueName, active: 0, waiting: 0, failed: 0, completed: 0, history: [], jobs: [] });
  }
}
