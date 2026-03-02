import { NextRequest } from "next/server"

const statuses = ["active", "waiting", "failed", "completed", "delayed"] as const
const mockJobs = Array.from({ length: 50 }, (_, i) => ({
  id: `job-${i}`,
  jobIdBullmq: `bull-${1000 + i}`,
  queueName: ["email-queue", "image-resize", "pdf-export"][i % 3],
  name: `process-task-${i}`,
  status: statuses[i % statuses.length],
  payload: { userId: `user-${i}`, data: `item-${i}` },
  error: i % 5 === 4 ? "Connection timeout after 30s" : null,
  stackTrace:
    i % 5 === 4
      ? "Error: Connection timeout\n  at Queue.process (/app/src/queue.js:42:11)\n  at process.nextTick"
      : null,
  durationMs: Math.floor(Math.random() * 5000),
  createdAt: new Date(Date.now() - i * 120000).toISOString(),
}))

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const state = url.searchParams.get("state") || ""
  const queue = url.searchParams.get("queue") || ""
  const search = url.searchParams.get("search") || ""
  const page = parseInt(url.searchParams.get("page") || "1", 10)
  const pageSize = 25

  try {
    const { db, schema } = await import("@/lib/db")
    const { desc, eq, ilike, and, count } = await import("drizzle-orm")
    const { sql } = await import("drizzle-orm")

    const conditions = []
    if (state && ["active", "waiting", "failed", "completed", "delayed"].includes(state)) {
      conditions.push(eq(schema.jobs.status, state as typeof statuses[number]))
    }
    if (queue) conditions.push(eq(schema.jobs.queueName, queue))
    if (search) conditions.push(ilike(schema.jobs.name, `%${search}%`))

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [totalRes] = await db.select({ count: count() }).from(schema.jobs).where(where)
    const total = Number(totalRes?.count ?? 0)

    const jobs = await db
      .select()
      .from(schema.jobs)
      .where(where)
      .orderBy(desc(schema.jobs.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return Response.json({
      jobs,
      total,
      page,
      pages: Math.ceil(total / pageSize),
    })
  } catch {
    let filtered = mockJobs
    if (state) filtered = filtered.filter((j) => j.status === state)
    if (queue) filtered = filtered.filter((j) => j.queueName === queue)
    if (search)
      filtered = filtered.filter((j) =>
        j.name.toLowerCase().includes(search.toLowerCase())
      )
    const total = filtered.length
    const sliced = filtered.slice((page - 1) * pageSize, page * pageSize)
    return Response.json({ jobs: sliced, total, page, pages: Math.ceil(total / pageSize) })
  }
}
