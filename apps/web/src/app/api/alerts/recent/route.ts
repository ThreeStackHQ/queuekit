const mockAlerts = [
  {
    id: "alert-1",
    queueName: "email-queue",
    condition: "Failure rate > 10%",
    triggeredAt: new Date(Date.now() - 15 * 60000).toISOString(),
    status: "fired",
  },
  {
    id: "alert-2",
    queueName: "image-resize",
    condition: "Queue depth > 100 jobs",
    triggeredAt: new Date(Date.now() - 45 * 60000).toISOString(),
    status: "resolved",
  },
]

export async function GET() {
  try {
    const { db, schema } = await import("@/lib/db")
    const { desc } = await import("drizzle-orm")
    const items = await db
      .select()
      .from(schema.alertHistory)
      .orderBy(desc(schema.alertHistory.triggeredAt))
      .limit(5)
    return Response.json(items)
  } catch {
    return Response.json(mockAlerts)
  }
}
