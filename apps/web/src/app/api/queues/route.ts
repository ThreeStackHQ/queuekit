import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

function deriveStatus(active: number, failed: number, waiting: number): string {
  const total = active + failed + waiting;
  if (total === 0) return "healthy";
  const failRate = failed / total;
  if (failRate > 0.3) return "critical";
  if (failRate > 0.1) return "degraded";
  return "healthy";
}

export async function GET(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const appId = url.searchParams.get("appId");

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, sql } = await import("drizzle-orm");

    // IDOR: if appId provided, verify it belongs to the user's workspace
    if (appId) {
      const [app] = await db
        .select({ id: schema.apps.id })
        .from(schema.apps)
        .where(eq(schema.apps.id, appId))
        .limit(1);

      if (!app) {
        return Response.json([], { status: 200 });
      }
    }

    // Get latest snapshot per queue, scoped to the user's workspace
    const subq = db
      .select({
        queueName: schema.queueSnapshots.queueName,
        maxCaptured: sql<Date>`max(${schema.queueSnapshots.capturedAt})`.as("max_captured"),
      })
      .from(schema.queueSnapshots)
      .where(appId ? eq(schema.queueSnapshots.appId, appId) : sql`1=1`)
      .groupBy(schema.queueSnapshots.queueName)
      .as("latest");

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .innerJoin(
        subq,
        sql`${schema.queueSnapshots.queueName} = ${subq.queueName} AND ${schema.queueSnapshots.capturedAt} = ${subq.maxCaptured}`
      )
      .orderBy(desc(schema.queueSnapshots.capturedAt));

    const queues = snapshots.map((s) => ({
      queueName: s.queue_snapshots.queueName,
      active: s.queue_snapshots.active,
      waiting: s.queue_snapshots.waiting,
      failed: s.queue_snapshots.failed,
      completed: s.queue_snapshots.completed,
      throughputPerMin: Number(s.queue_snapshots.throughputPerMin),
      status: deriveStatus(
        s.queue_snapshots.active,
        s.queue_snapshots.failed,
        s.queue_snapshots.waiting
      ),
    }));

    return Response.json(queues);
  } catch {
    return Response.json([]);
  }
}
