import { NextRequest } from "next/server"

const mockQueues = [
  {
    queueName: "email-queue",
    active: 5,
    waiting: 23,
    failed: 2,
    completed: 1240,
    throughputPerMin: 8.2,
    status: "healthy",
  },
  {
    queueName: "image-resize",
    active: 12,
    waiting: 87,
    failed: 0,
    completed: 5432,
    throughputPerMin: 22.1,
    status: "healthy",
  },
  {
    queueName: "pdf-export",
    active: 1,
    waiting: 3,
    failed: 15,
    completed: 890,
    throughputPerMin: 1.3,
    status: "degraded",
  },
]

function deriveStatus(active: number, failed: number, waiting: number): string {
  const total = active + failed + waiting
  if (total === 0) return "healthy"
  const failRate = failed / total
  if (failRate > 0.3) return "critical"
  if (failRate > 0.1) return "degraded"
  return "healthy"
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const appId = url.searchParams.get("appId")

  try {
    const { db, schema } = await import("@/lib/db")
    const { desc, eq, sql } = await import("drizzle-orm")

    // Get latest snapshot per queue
    const subq = db
      .select({
        queueName: schema.queueSnapshots.queueName,
        maxCaptured: sql<Date>`max(${schema.queueSnapshots.capturedAt})`.as("max_captured"),
      })
      .from(schema.queueSnapshots)
      .where(appId ? eq(schema.queueSnapshots.appId, appId) : sql`1=1`)
      .groupBy(schema.queueSnapshots.queueName)
      .as("latest")

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .innerJoin(
        subq,
        sql`${schema.queueSnapshots.queueName} = ${subq.queueName} AND ${schema.queueSnapshots.capturedAt} = ${subq.maxCaptured}`
      )
      .orderBy(desc(schema.queueSnapshots.capturedAt))

    const queues = snapshots.map((s) => ({
      queueName: s.queue_snapshots.queueName,
      active: s.queue_snapshots.active,
      waiting: s.queue_snapshots.waiting,
      failed: s.queue_snapshots.failed,
      completed: s.queue_snapshots.completed,
      throughputPerMin: Number(s.queue_snapshots.throughputPerMin),
      status: deriveStatus(s.queue_snapshots.active, s.queue_snapshots.failed, s.queue_snapshots.waiting),
    }))

    return Response.json(queues)
  } catch {
    return Response.json(mockQueues)
  }
}
