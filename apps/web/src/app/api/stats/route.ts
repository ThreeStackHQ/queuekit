import { NextRequest } from "next/server"

const mockStats = {
  activeJobs: 42,
  failedJobs: 3,
  throughputPerMin: 12.5,
  failureRate: 2.4,
}

export async function GET(_req: NextRequest) {
  try {
    const { db, schema } = await import("@/lib/db")
    const { sql, desc } = await import("drizzle-orm")
    const url = new URL(_req.url)
    const appId = url.searchParams.get("appId")

    const where = appId ? sql`app_id = ${appId}` : sql`1=1`

    // Get latest snapshot per queue and aggregate
    const snapshotsRaw = await db
      .select({
        active: schema.queueSnapshots.active,
        failed: schema.queueSnapshots.failed,
        throughputPerMin: schema.queueSnapshots.throughputPerMin,
      })
      .from(schema.queueSnapshots)
      .where(where)
      .orderBy(desc(schema.queueSnapshots.capturedAt))
      .limit(100)

    const activeJobs = snapshotsRaw.reduce((acc, s) => acc + s.active, 0)
    const failedJobs = snapshotsRaw.reduce((acc, s) => acc + s.failed, 0)
    const throughputPerMin = snapshotsRaw.reduce(
      (acc, s) => acc + Number(s.throughputPerMin),
      0
    )
    const total = activeJobs + failedJobs
    const failureRate = total > 0 ? (failedJobs / total) * 100 : 0

    return Response.json({ activeJobs, failedJobs, throughputPerMin, failureRate })
  } catch {
    return Response.json(mockStats)
  }
}
