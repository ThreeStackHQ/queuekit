import { NextRequest } from "next/server"

const mockRules = [
  {
    id: "rule-1",
    queueName: "email-queue",
    condition: "failure_rate",
    threshold: 10,
    windowMinutes: 15,
    channel: "email",
    channelValue: "admin@example.com",
    enabled: true,
    lastFiredAt: new Date(Date.now() - 15 * 60000).toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: "rule-2",
    queueName: "image-resize",
    condition: "queue_depth",
    threshold: 100,
    windowMinutes: 5,
    channel: "slack",
    channelValue: "https://hooks.slack.com/...",
    enabled: false,
    lastFiredAt: null,
    createdAt: new Date().toISOString(),
  },
]

const mockHistory = [
  {
    id: "hist-1",
    queueName: "email-queue",
    condition: "failure_rate > 10%",
    triggeredAt: new Date(Date.now() - 15 * 60000).toISOString(),
    status: "fired",
  },
  {
    id: "hist-2",
    queueName: "image-resize",
    condition: "queue_depth > 100",
    triggeredAt: new Date(Date.now() - 90 * 60000).toISOString(),
    status: "resolved",
  },
]

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const appId = url.searchParams.get("appId")

  try {
    const { db, schema } = await import("@/lib/db")
    const { desc } = await import("drizzle-orm")
    const rules = await db.select().from(schema.alertRules).orderBy(desc(schema.alertRules.createdAt))
    const history = await db.select().from(schema.alertHistory).orderBy(desc(schema.alertHistory.triggeredAt)).limit(20)
    return Response.json({ rules, history })
  } catch {
    return Response.json({ rules: mockRules, history: mockHistory })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as {
      workspaceId: string
      queueName: string
      condition: "failure_rate" | "queue_depth" | "job_stuck"
      threshold: number
      windowMinutes: number
      channel: "email" | "slack"
      channelValue: string
    }
    const { db, schema } = await import("@/lib/db")
    const channelConfig = body.channel === "email"
      ? { email: body.channelValue }
      : { webhookUrl: body.channelValue }
    const [rule] = await db
      .insert(schema.alertRules)
      .values({
        workspaceId: body.workspaceId,
        appId: body.workspaceId, // fallback; caller should pass appId separately
        queueName: body.queueName,
        condition: body.condition,
        threshold: String(body.threshold),
        windowMin: body.windowMinutes,
        channel: body.channel,
        channelConfig,
        enabled: true,
      })
      .returning()
    return Response.json(rule, { status: 201 })
  } catch {
    return Response.json(
      { ...mockRules[0], id: `rule-${Date.now()}`, createdAt: new Date().toISOString() },
      { status: 201 }
    )
  }
}
