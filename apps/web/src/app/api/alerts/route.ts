export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { alertRules } from "@queuekit/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/session";

// ─── Schemas ─────────────────────────────────────────────────────────────────

const createAlertSchema = z.object({
  appId: z.string().uuid().optional(),
  queueName: z.string().optional(),
  condition: z.enum(["failure_rate", "queue_depth", "job_stuck"]),
  threshold: z.number().positive(),
  windowMin: z.number().int().min(1).max(1440).default(5),
  channel: z.enum(["email", "slack"]),
  channelConfig: z
    .object({
      email: z.string().email().optional(),
      webhookUrl: z.string().url().optional(),
    })
    .refine(
      (c) => c.email || c.webhookUrl,
      "Either email or webhookUrl must be provided"
    ),
  enabled: z.boolean().default(true),
});

// ─── GET /api/alerts ─────────────────────────────────────────────────────────

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rules = await db.query.alertRules.findMany({
    where: eq(alertRules.workspaceId, auth.workspaceId),
    orderBy: (r, { desc }) => [desc(r.createdAt)],
    with: {
      app: { columns: { id: true, name: true, slug: true } },
    },
  });

  return NextResponse.json({ rules });
}

// ─── POST /api/alerts ────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof createAlertSchema>;
  try {
    body = createAlertSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", issues: err.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const [rule] = await db
    .insert(alertRules)
    .values({
      workspaceId: auth.workspaceId,
      appId: body.appId ?? null,
      queueName: body.queueName ?? null,
      condition: body.condition,
      threshold: body.threshold.toFixed(2),
      windowMin: body.windowMin,
      channel: body.channel,
      channelConfig: body.channelConfig,
      enabled: body.enabled,
    })
    .returning();

  return NextResponse.json({ rule }, { status: 201 });
}
