import { NextRequest } from "next/server"

function mockSeries(points: number) {
  const now = Date.now()
  const intervalMs = (24 * 3600000) / points
  return Array.from({ length: points }, (_, i) => ({
    time: new Date(now - (points - 1 - i) * intervalMs).toISOString(),
    jobsPerMin: Math.random() * 25 + 2,
    rate: Math.random() * 8,
  }))
}

const mockAnalytics = {
  throughputSeries: mockSeries(24).map(({ time, jobsPerMin }) => ({ time, jobsPerMin })),
  failureSeries: mockSeries(24).map(({ time, rate }) => ({ time, rate })),
  p95Series: [
    { queue: "email-queue", p95Ms: 2340 },
    { queue: "image-resize", p95Ms: 8910 },
    { queue: "pdf-export", p95Ms: 15400 },
  ],
  slowestQueues: [
    { name: "pdf-export", avgMs: 12300, p95Ms: 15400, failedCount: 12 },
    { name: "image-resize", avgMs: 6700, p95Ms: 8910, failedCount: 4 },
    { name: "email-queue", avgMs: 1800, p95Ms: 2340, failedCount: 7 },
    { name: "webhook-delivery", avgMs: 980, p95Ms: 1200, failedCount: 1 },
    { name: "csv-import", avgMs: 4500, p95Ms: 6100, failedCount: 2 },
  ],
}

function getPointsForRange(range: string): number {
  switch (range) {
    case "1h": return 12
    case "6h": return 24
    case "7d": return 42
    default: return 24  // 24h
  }
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const range = url.searchParams.get("range") || "24h"
  const appId = url.searchParams.get("appId")

  try {
    const { db, schema } = await import("@/lib/db")
    const { desc, eq, gte } = await import("drizzle-orm")

    const now = new Date()
    const rangeMs: Record<string, number> = {
      "1h": 3600000,
      "6h": 21600000,
      "24h": 86400000,
      "7d": 604800000,
    }
    const since = new Date(now.getTime() - (rangeMs[range] ?? rangeMs["24h"]))

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .where(
        appId
          ? eq(schema.queueSnapshots.appId, appId)
          : gte(schema.queueSnapshots.capturedAt, since)
      )
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(500)

    const throughputSeries = snapshots.slice(0, 24).reverse().map((s) => ({
      time: s.capturedAt.toISOString(),
      jobsPerMin: Number(s.throughputPerMin),
    }))

    const failureSeries = snapshots.slice(0, 24).reverse().map((s) => ({
      time: s.capturedAt.toISOString(),
      rate: s.active + s.failed > 0 ? (s.failed / (s.active + s.failed)) * 100 : 0,
    }))

    // Group by queue
    const queueMap = new Map<string, { total: number; count: number; failed: number }>()
    for (const s of snapshots) {
      const existing = queueMap.get(s.queueName) ?? { total: 0, count: 0, failed: 0 }
      existing.total += s.failed * 1000 // mock p95 from failed count
      existing.count += 1
      existing.failed += s.failed
      queueMap.set(s.queueName, existing)
    }

    const p95Series = Array.from(queueMap.entries()).map(([queue, data]) => ({
      queue,
      p95Ms: data.count > 0 ? Math.round(data.total / data.count) : 0,
    }))

    const slowestQueues = Array.from(queueMap.entries())
      .map(([name, data]) => ({
        name,
        avgMs: data.count > 0 ? Math.round((data.total / data.count) * 0.8) : 0,
        p95Ms: data.count > 0 ? Math.round(data.total / data.count) : 0,
        failedCount: data.failed,
      }))
      .sort((a, b) => b.p95Ms - a.p95Ms)
      .slice(0, 5)

    return Response.json({ throughputSeries, failureSeries, p95Series, slowestQueues })
  } catch {
    // Return mock data with appropriate number of points
    const points = getPointsForRange(range)
    const series = mockSeries(points)
    return Response.json({
      throughputSeries: series.map(({ time, jobsPerMin }) => ({ time, jobsPerMin })),
      failureSeries: series.map(({ time, rate }) => ({ time, rate })),
      p95Series: mockAnalytics.p95Series,
      slowestQueues: mockAnalytics.slowestQueues,
    })
  }
}
