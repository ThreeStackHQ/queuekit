import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function GET(_req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  const url = new URL(_req.url);
  const appId = url.searchParams.get("appId");

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, sql, and } = await import("drizzle-orm");

    // IDOR: scope to the user's workspace apps
    const where = appId
      ? and(
          eq(schema.queueSnapshots.appId, appId),
          sql`EXISTS (SELECT 1 FROM apps WHERE apps.id = ${appId} AND apps.workspace_id = ${auth.workspaceId})`
        )
      : sql`app_id IN (SELECT id FROM apps WHERE workspace_id = ${auth.workspaceId})`;

    const snapshotsRaw = await db
      .select({
        active: schema.queueSnapshots.active,
        failed: schema.queueSnapshots.failed,
        throughputPerMin: schema.queueSnapshots.throughputPerMin,
      })
      .from(schema.queueSnapshots)
      .where(where)
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(100);

    const activeJobs = snapshotsRaw.reduce((acc, s) => acc + s.active, 0);
    const failedJobs = snapshotsRaw.reduce((acc, s) => acc + s.failed, 0);
    const throughputPerMin = snapshotsRaw.reduce((acc, s) => acc + Number(s.throughputPerMin), 0);
    const total = activeJobs + failedJobs;
    const failureRate = total > 0 ? (failedJobs / total) * 100 : 0;

    return Response.json({ activeJobs, failedJobs, throughputPerMin, failureRate });
  } catch {
    return Response.json({ activeJobs: 0, failedJobs: 0, throughputPerMin: 0, failureRate: 0 });
  }
}
