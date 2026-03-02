import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jobs, workspaces } from "@queuekit/db";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // Auth via X-API-Key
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
    columns: { id: true },
    with: { apps: { columns: { id: true } } },
  });

  if (!workspace) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  const appIds = workspace.apps.map((a) => a.id);
  if (appIds.length === 0) {
    return NextResponse.json({ error: "No apps in workspace" }, { status: 404 });
  }

  // Find job
  const job = await db.query.jobs.findFirst({
    where: eq(jobs.id, params.id),
    columns: { id: true, appId: true, status: true, retryRequested: true },
  });

  if (!job || !appIds.includes(job.appId)) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (job.retryRequested) {
    return NextResponse.json(
      { error: "Retry already requested for this job" },
      { status: 409 }
    );
  }

  await db
    .update(jobs)
    .set({ retryRequested: true })
    .where(eq(jobs.id, params.id));

  return NextResponse.json({
    success: true,
    message: "Retry requested. The job will be retried on next agent poll.",
    jobId: params.id,
  });
}
