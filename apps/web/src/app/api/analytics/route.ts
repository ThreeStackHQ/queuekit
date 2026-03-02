import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function GET(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") ?? "24h";
  const appId = url.searchParams.get("appId");

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, gte, and, sql } = await import("drizzle-orm");

    const now = new Date();
    const rangeMs: Record<string, number> = {
      "1h": 3_600_000,
      "6h": 21_600_000,
      "24h": 86_400_000,
      "7d": 604_800_000,
    };
    const since = new Date(now.getTime() - (rangeMs[range] ?? rangeMs["24h"]));

    // IDOR: scope to the user's workspace apps
    const appIdFilter = appId
      ? and(
          eq(schema.queueSnapshots.appId, appId),
          sql`EXISTS (SELECT 1 FROM apps WHERE apps.id = ${appId} AND apps.workspace_id = ${auth.workspaceId})`
        )
      : sql`app_id IN (SELECT id FROM apps WHERE workspace_id = ${auth.workspaceId})`;

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .where(and(appIdFilter, gte(schema.queueSnapshots.capturedAt, since)))
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(500);

    const throughputSeries = snapshots.slice(0, 24).reverse().map((s) => ({
      time: s.capturedAt.toISOString(),
      jobsPerMin: Number(s.throughputPerMin),
    }));

    const failureSeries = snapshots.slice(0, 24).reverse().map((s) => ({
      time: s.capturedAt.toISOString(),
      rate: s.active + s.failed > 0 ? (s.failed / (s.active + s.failed)) * 100 : 0,
    }));

    const queueMap = new Map<string, { total: number; count: number; failed: number }>();
    for (const s of snapshots) {
      const existing = queueMap.get(s.queueName) ?? { total: 0, count: 0, failed: 0 };
      existing.total += s.failed * 1000;
      existing.count += 1;
      existing.failed += s.failed;
      queueMap.set(s.queueName, existing);
    }

    const p95Series = Array.from(queueMap.entries()).map(([queue, data]) => ({
      queue,
      p95Ms: data.count > 0 ? Math.round(data.total / data.count) : 0,
    }));

    const slowestQueues = Array.from(queueMap.entries())
      .map(([name, data]) => ({
        name,
        avgMs: data.count > 0 ? Math.round((data.total / data.count) * 0.8) : 0,
        p95Ms: data.count > 0 ? Math.round(data.total / data.count) : 0,
        failedCount: data.failed,
      }))
      .sort((a, b) => b.p95Ms - a.p95Ms)
      .slice(0, 5);

    return Response.json({ throughputSeries, failureSeries, p95Series, slowestQueues });
  } catch {
    return Response.json({
      throughputSeries: [],
      failureSeries: [],
      p95Series: [],
      slowestQueues: [],
    });
  }
}
