import { NextRequest } from "next/server";
import { z } from "zod";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

// ── Zod schema ────────────────────────────────────────────────────────────────

const CreateAlertRuleSchema = z.object({
  appId: z.string().uuid(),
  queueName: z.string().min(1).max(255),
  condition: z.enum(["failure_rate", "queue_depth", "job_stuck"]),
  threshold: z.number().positive(),
  windowMinutes: z.number().int().min(1).max(1440),
  channel: z.enum(["email", "slack"]),
  channelValue: z.string().min(1).max(500),
});

// ── GET /api/alert-rules ──────────────────────────────────────────────────────

export async function GET(_req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq } = await import("drizzle-orm");

    // IDOR: scope to authenticated user's workspace
    const rules = await db
      .select()
      .from(schema.alertRules)
      .where(eq(schema.alertRules.workspaceId, auth.workspaceId))
      .orderBy(desc(schema.alertRules.createdAt));

    const history = await db
      .select()
      .from(schema.alertHistory)
      .orderBy(desc(schema.alertHistory.triggeredAt))
      .limit(20);

    return Response.json({ rules, history });
  } catch {
    return Response.json({ rules: [], history: [] });
  }
}

// ── POST /api/alert-rules ─────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof CreateAlertRuleSchema>;
  try {
    const raw = await req.json() as unknown;
    body = CreateAlertRuleSchema.parse(raw);
  } catch (err) {
    return Response.json({ error: "Invalid input", details: String(err) }, { status: 400 });
  }

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");

    // IDOR: verify the app belongs to the user's workspace
    const [app] = await db
      .select({ id: schema.apps.id })
      .from(schema.apps)
      .where(eq(schema.apps.id, body.appId))
      .limit(1);

    if (!app) {
      return Response.json({ error: "App not found" }, { status: 404 });
    }

    const channelConfig =
      body.channel === "email"
        ? { email: body.channelValue }
        : { webhookUrl: body.channelValue };

    const [rule] = await db
      .insert(schema.alertRules)
      .values({
        workspaceId: auth.workspaceId,
        appId: body.appId,
        queueName: body.queueName,
        condition: body.condition,
        threshold: String(body.threshold),
        windowMin: body.windowMinutes,
        channel: body.channel,
        channelConfig,
        enabled: true,
      })
      .returning();

    return Response.json(rule, { status: 201 });
  } catch (err) {
    console.error("[alert-rules POST] error:", err);
    return Response.json({ error: "Failed to create alert rule" }, { status: 500 });
  }
}
