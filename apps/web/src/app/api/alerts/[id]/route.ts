export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { alertRules } from "@queuekit/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "@/lib/session";

const patchSchema = z.object({
  enabled: z.boolean().optional(),
  threshold: z.number().positive().optional(),
  windowMin: z.number().int().min(1).max(1440).optional(),
  channel: z.enum(["email", "slack"]).optional(),
  channelConfig: z
    .object({
      email: z.string().email().optional(),
      webhookUrl: z.string().url().optional(),
    })
    .optional(),
  queueName: z.string().optional(),
});

// ─── PATCH /api/alerts/:id ────────────────────────────────────────────────────

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", issues: err.issues },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updates: Partial<{
    enabled: boolean;
    threshold: string;
    windowMin: number;
    channel: "email" | "slack";
    channelConfig: { email?: string; webhookUrl?: string };
    queueName: string | null;
  }> = {};

  if (body.enabled !== undefined) updates.enabled = body.enabled;
  if (body.threshold !== undefined)
    updates.threshold = body.threshold.toFixed(2);
  if (body.windowMin !== undefined) updates.windowMin = body.windowMin;
  if (body.channel !== undefined) updates.channel = body.channel;
  if (body.channelConfig !== undefined)
    updates.channelConfig = body.channelConfig;
  if (body.queueName !== undefined) updates.queueName = body.queueName;

  const [updated] = await db
    .update(alertRules)
    .set(updates)
    .where(
      and(
        eq(alertRules.id, params.id),
        eq(alertRules.workspaceId, auth.workspaceId)
      )
    )
    .returning();

  if (!updated) {
    return NextResponse.json(
      { error: "Alert rule not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ rule: updated });
}

// ─── DELETE /api/alerts/:id ──────────────────────────────────────────────────

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const [deleted] = await db
    .delete(alertRules)
    .where(
      and(
        eq(alertRules.id, params.id),
        eq(alertRules.workspaceId, auth.workspaceId)
      )
    )
    .returning({ id: alertRules.id });

  if (!deleted) {
    return NextResponse.json(
      { error: "Alert rule not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, id: deleted.id });
}
