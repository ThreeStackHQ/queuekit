import { NextRequest } from "next/server";
import { z } from "zod";
import { verifyApiKey } from "@/lib/apiKey";
import { checkRateLimit } from "@/lib/rateLimit";
import { getTierLimits } from "@/lib/tier";

// ── Input Schema ──────────────────────────────────────────────────────────────

const JobSnapshotSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["active", "waiting", "failed", "completed", "delayed"]),
  payload: z.unknown().optional(),
  error: z.string().optional(),
  stackTrace: z.string().optional(),
  durationMs: z.number().int().optional(),
  createdAt: z.string().datetime().optional(),
  processedAt: z.string().datetime().optional(),
});

const QueueMetricsSchema = z.object({
  queueName: z.string().min(1).max(255),
  active: z.number().int().min(0),
  waiting: z.number().int().min(0),
  failed: z.number().int().min(0),
  completed: z.number().int().min(0),
  delayed: z.number().int().min(0),
  throughputPerMin: z.number().min(0),
  jobs: z.array(JobSnapshotSchema).max(200),
});

const IngestBodySchema = z.object({
  metrics: z.array(QueueMetricsSchema).min(1).max(500),
});

// ── Route ─────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  // 1. Extract Bearer token
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return Response.json({ error: "Missing API key" }, { status: 401 });
  }
  const rawKey = authHeader.slice(7).trim();
  if (!rawKey) {
    return Response.json({ error: "Missing API key" }, { status: 401 });
  }

  // 2. Look up workspace by matching hashed API key
  //    We compare in constant-time to prevent timing attacks (SEC-002)
  let workspace: Awaited<ReturnType<typeof findWorkspaceByKey>>;
  try {
    workspace = await findWorkspaceByKey(rawKey);
  } catch {
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
  if (!workspace) {
    return Response.json({ error: "Invalid API key" }, { status: 401 });
  }

  // 3. Rate limit per workspace (tier-aware)
  const limits = getTierLimits(workspace.plan);
  const allowed = checkRateLimit(
    `ingest:${workspace.id}`,
    limits.ingestRatePerMin,
    60_000
  );
  if (!allowed) {
    return Response.json(
      { error: "Rate limit exceeded. Upgrade your plan for higher limits." },
      { status: 429 }
    );
  }

  // 4. Find the app that belongs to this workspace
  const app = await findApp(workspace.id);
  if (!app) {
    return Response.json({ error: "No app found for this API key" }, { status: 404 });
  }

  // 5. Validate body
  let body: z.infer<typeof IngestBodySchema>;
  try {
    const raw = await req.json() as unknown;
    body = IngestBodySchema.parse(raw);
  } catch (err) {
    return Response.json({ error: "Invalid request body", details: String(err) }, { status: 400 });
  }

  // 6. Upsert queue snapshots + job records
  try {
    const { db, schema } = await import("@/lib/db");
    const now = new Date();

    for (const metric of body.metrics) {
      // Upsert queue snapshot (always insert — snapshot history)
      await db.insert(schema.queueSnapshots).values({
        appId: app.id,
        queueName: metric.queueName,
        active: metric.active,
        waiting: metric.waiting,
        failed: metric.failed,
        completed: metric.completed,
        delayed: metric.delayed,
        throughputPerMin: String(metric.throughputPerMin),
        capturedAt: now,
      });

      // Upsert jobs — dedup by jobIdBullmq + appId
      for (const job of metric.jobs) {
        await db
          .insert(schema.jobs)
          .values({
            appId: app.id,
            queueName: metric.queueName,
            jobIdBullmq: job.id,
            name: job.name,
            status: job.status,
            payload: job.payload ?? null,
            error: job.error ?? null,
            stackTrace: job.stackTrace ?? null,
            durationMs: job.durationMs ?? null,
            processedAt: job.processedAt ? new Date(job.processedAt) : null,
          })
          .onConflictDoUpdate({
            target: [schema.jobs.appId, schema.jobs.jobIdBullmq],
            set: {
              status: job.status,
              error: job.error ?? null,
              stackTrace: job.stackTrace ?? null,
              durationMs: job.durationMs ?? null,
              processedAt: job.processedAt ? new Date(job.processedAt) : null,
            },
          });
      }
    }

    return Response.json({ ok: true, queues: body.metrics.length }, { status: 200 });
  } catch (err) {
    console.error("[ingest] DB error:", err);
    return Response.json({ error: "Failed to store metrics" }, { status: 500 });
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function findWorkspaceByKey(rawKey: string) {
  const { db, schema } = await import("@/lib/db");
  // Fetch all workspaces and compare in constant-time (SEC-002)
  // In production, index on apiKeyHash for fast lookup; timing is within DB round-trip
  const workspaces = await db
    .select({ id: schema.workspaces.id, plan: schema.workspaces.plan, apiKeyHash: schema.workspaces.apiKeyHash })
    .from(schema.workspaces);

  for (const ws of workspaces) {
    if (verifyApiKey(rawKey, ws.apiKeyHash)) {
      return ws;
    }
  }
  return null;
}

async function findApp(workspaceId: string) {
  const { db, schema } = await import("@/lib/db");
  const { eq } = await import("drizzle-orm");
  const [app] = await db
    .select({ id: schema.apps.id })
    .from(schema.apps)
    .where(eq(schema.apps.workspaceId, workspaceId))
    .limit(1);
  return app ?? null;
}
