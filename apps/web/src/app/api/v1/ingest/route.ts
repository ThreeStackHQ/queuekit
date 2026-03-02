export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { db } from "@/lib/db";
import {
  workspaces,
  apps,
  queueSnapshots,
  jobs,
} from "@queuekit/db";
import { eq, and } from "drizzle-orm";
import { checkRateLimit } from "@/lib/rateLimit";

// ─── Zod Schemas ─────────────────────────────────────────────────────────────

const jobSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["active", "waiting", "failed", "completed", "delayed"]),
  payload: z.unknown().optional(),
  error: z.string().optional(),
  duration_ms: z.number().int().optional(),
  created_at: z.string().optional(),
  processed_at: z.string().optional(),
});

const queueSchema = z.object({
  name: z.string().min(1),
  active: z.number().int().min(0),
  waiting: z.number().int().min(0),
  failed: z.number().int().min(0),
  completed: z.number().int().min(0),
  delayed: z.number().int().min(0),
  throughput_per_min: z.number().min(0),
  jobs: z.array(jobSchema).optional().default([]),
});

const bodySchema = z.object({
  queues: z.array(queueSchema).min(1),
});

// ─── POST /api/v1/ingest ─────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  // 1. Auth: X-API-Key header → SHA-256 → lookup workspace
  const apiKeyRaw = req.headers.get("X-API-Key");
  if (!apiKeyRaw) {
    return NextResponse.json({ error: "Missing X-API-Key header" }, { status: 401 });
  }

  const apiKeyHash = crypto
    .createHash("sha256")
    .update(apiKeyRaw)
    .digest("hex");

  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.apiKeyHash, apiKeyHash),
    columns: { id: true, plan: true },
  });

  if (!workspace) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  // 2. Rate limit: 60 req/min per apiKey
  const { allowed } = checkRateLimit(`ingest:${apiKeyHash}`, 60, 60_000);
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Max 60 requests/minute." },
      { status: 429 }
    );
  }

  // 3. Parse body
  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request body", issues: err.issues },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // 4. Resolve app_id from X-App-Slug header (or use first workspace app)
  const appSlug = req.headers.get("X-App-Slug");
  let resolvedAppId: string | null = null;

  if (appSlug) {
    const app = await db.query.apps.findFirst({
      where: and(
        eq(apps.slug, appSlug),
        eq(apps.workspaceId, workspace.id)
      ),
      columns: { id: true },
    });
    resolvedAppId = app?.id ?? null;
  }

  if (!resolvedAppId) {
    // Fallback: first app in workspace
    const firstApp = await db.query.apps.findFirst({
      where: eq(apps.workspaceId, workspace.id),
      columns: { id: true },
    });
    resolvedAppId = firstApp?.id ?? null;
  }

  if (!resolvedAppId) {
    return NextResponse.json(
      { error: "No app found. Create an app in your dashboard first." },
      { status: 422 }
    );
  }

  // 5. Process each queue
  let queuesProcessed = 0;

  for (const queue of body.queues) {
    // Insert queue_snapshot
    await db.insert(queueSnapshots).values({
      appId: resolvedAppId,
      queueName: queue.name,
      active: queue.active,
      waiting: queue.waiting,
      failed: queue.failed,
      completed: queue.completed,
      delayed: queue.delayed,
      throughputPerMin: queue.throughput_per_min.toFixed(2),
    });

    // Insert failed jobs (dedup on job_id_bullmq + app_id)
    const failedJobs = queue.jobs.filter((j) => j.status === "failed");
    for (const job of failedJobs) {
      // Check if already exists
      const existing = await db.query.jobs.findFirst({
        where: and(
          eq(jobs.appId, resolvedAppId),
          eq(jobs.jobIdBullmq, job.id)
        ),
        columns: { id: true },
      });

      if (!existing) {
        await db.insert(jobs).values({
          appId: resolvedAppId,
          queueName: queue.name,
          jobIdBullmq: job.id,
          name: job.name,
          status: job.status,
          payload: job.payload as Record<string, unknown> | null,
          error: job.error,
          durationMs: job.duration_ms,
          createdAt: job.created_at ? new Date(job.created_at) : new Date(),
          processedAt: job.processed_at ? new Date(job.processed_at) : null,
        });
      }
    }

    queuesProcessed++;
  }

  return NextResponse.json({
    received: true,
    queues_processed: queuesProcessed,
  });
}
