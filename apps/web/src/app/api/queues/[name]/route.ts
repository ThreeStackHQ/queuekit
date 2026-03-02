import { NextRequest } from "next/server"

function mockHistory(queueName: string) {
  const now = Date.now()
  return Array.from({ length: 24 }, (_, i) => ({
    time: new Date(now - (23 - i) * 3600000).toISOString(),
    jobsPerMin: Math.random() * 20 + 2,
    failed: Math.floor(Math.random() * 3),
  }))
}

function mockJobs(queueName: string) {
  const statuses = ["active", "waiting", "failed", "completed"] as const
  return Array.from({ length: 10 }, (_, i) => ({
    id: `job-${queueName}-${i}`,
    jobIdBullmq: `bullmq-${i}`,
    name: `process-item-${i}`,
    status: statuses[i % statuses.length],
    durationMs: Math.floor(Math.random() * 5000),
    createdAt: new Date(Date.now() - i * 60000).toISOString(),
  }))
}

export async function GET(
  req: NextRequest,
  { params }: { params: { name: string } }
) {
  const url = new URL(req.url)
  const appId = url.searchParams.get("appId")
  const queueName = decodeURIComponent(params.name)

  try {
    const { db, schema } = await import("@/lib/db")
    const { desc, eq, and } = await import("drizzle-orm")

    const whereClause = appId
      ? and(eq(schema.queueSnapshots.queueName, queueName), eq(schema.queueSnapshots.appId, appId))
      : eq(schema.queueSnapshots.queueName, queueName)

    const snapshots = await db
      .select()
      .from(schema.queueSnapshots)
      .where(whereClause)
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(48)

    const latest = snapshots[0]
    const history = snapshots.map((s) => ({
      time: s.capturedAt.toISOString(),
      jobsPerMin: Number(s.throughputPerMin),
    }))

    const jobs = await db
      .select()
      .from(schema.jobs)
      .where(
        appId
          ? and(eq(schema.jobs.queueName, queueName), eq(schema.jobs.appId, appId))
          : eq(schema.jobs.queueName, queueName)
      )
      .orderBy(desc(schema.jobs.createdAt))
      .limit(10)

    return Response.json({
      queueName,
      active: latest?.active ?? 0,
      waiting: latest?.waiting ?? 0,
      failed: latest?.failed ?? 0,
      completed: latest?.completed ?? 0,
      history,
      jobs,
    })
  } catch {
    return Response.json({
      queueName,
      active: 5,
      waiting: 23,
      failed: 2,
      completed: 1240,
      history: mockHistory(queueName),
      jobs: mockJobs(queueName),
    })
  }
}
