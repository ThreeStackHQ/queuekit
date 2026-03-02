import { NextRequest } from "next/server";
import { z } from "zod";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

// ── Zod schema (allowlist — only patchable fields) ───────────────────────────

const PatchAlertRuleSchema = z.object({
  queueName: z.string().min(1).max(255).optional(),
  condition: z.enum(["failure_rate", "queue_depth", "job_stuck"]).optional(),
  threshold: z.number().positive().optional(),
  windowMin: z.number().int().min(1).max(1440).optional(),
  channel: z.enum(["email", "slack"]).optional(),
  channelConfig: z
    .union([
      z.object({ email: z.string().email() }),
      z.object({ webhookUrl: z.string().url() }),
    ])
    .optional(),
  enabled: z.boolean().optional(),
});

// ── PATCH /api/alert-rules/[id] ──────────────────────────────────────────────

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof PatchAlertRuleSchema>;
  try {
    const raw = await req.json() as unknown;
    body = PatchAlertRuleSchema.parse(raw);
  } catch (err) {
    return Response.json({ error: "Invalid input", details: String(err) }, { status: 400 });
  }

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq, and } = await import("drizzle-orm");

    // IDOR: ensure the rule belongs to the authenticated user's workspace
    const [existing] = await db
      .select({ id: schema.alertRules.id })
      .from(schema.alertRules)
      .where(
        and(
          eq(schema.alertRules.id, params.id),
          eq(schema.alertRules.workspaceId, auth.workspaceId)
        )
      )
      .limit(1);

    if (!existing) {
      return Response.json({ error: "Alert rule not found" }, { status: 404 });
    }

    // Only update the allowlisted fields (no arbitrary field injection)
    const patchData: Record<string, unknown> = {};
    if (body.queueName !== undefined) patchData.queueName = body.queueName;
    if (body.condition !== undefined) patchData.condition = body.condition;
    if (body.threshold !== undefined) patchData.threshold = String(body.threshold);
    if (body.windowMin !== undefined) patchData.windowMin = body.windowMin;
    if (body.channel !== undefined) patchData.channel = body.channel;
    if (body.channelConfig !== undefined) patchData.channelConfig = body.channelConfig;
    if (body.enabled !== undefined) patchData.enabled = body.enabled;

    const [updated] = await db
      .update(schema.alertRules)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .set(patchData as any)
      .where(eq(schema.alertRules.id, params.id))
      .returning();

    return Response.json(updated);
  } catch (err) {
    console.error("[alert-rules PATCH] error:", err);
    return Response.json({ error: "Failed to update alert rule" }, { status: 500 });
  }
}

// ── DELETE /api/alert-rules/[id] ─────────────────────────────────────────────

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq, and } = await import("drizzle-orm");

    // IDOR: ensure the rule belongs to the authenticated user's workspace
    const deleted = await db
      .delete(schema.alertRules)
      .where(
        and(
          eq(schema.alertRules.id, params.id),
          eq(schema.alertRules.workspaceId, auth.workspaceId)
        )
      )
      .returning({ id: schema.alertRules.id });

    if (deleted.length === 0) {
      return Response.json({ error: "Alert rule not found" }, { status: 404 });
    }

    return Response.json({ success: true });
  } catch (err) {
    console.error("[alert-rules DELETE] error:", err);
    return Response.json({ error: "Failed to delete alert rule" }, { status: 500 });
  }
}
