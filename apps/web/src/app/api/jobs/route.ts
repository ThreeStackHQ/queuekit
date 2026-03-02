import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

const statuses = ["active", "waiting", "failed", "completed", "delayed"] as const;

export async function GET(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const state = url.searchParams.get("state") ?? "";
  const queue = url.searchParams.get("queue") ?? "";
  const search = url.searchParams.get("search") ?? "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const pageSize = 25;

  try {
    const { db, schema } = await import("@/lib/db");
    const { desc, eq, ilike, and, count, inArray } = await import("drizzle-orm");

    // IDOR: only show jobs for apps in the authenticated user's workspace
    const userApps = await db
      .select({ id: schema.apps.id })
      .from(schema.apps)
      .where(eq(schema.apps.workspaceId, auth.workspaceId));

    if (userApps.length === 0) {
      return Response.json({ jobs: [], total: 0, page: 1, pages: 0 });
    }

    const appIds = userApps.map((a) => a.id);

    const conditions = [inArray(schema.jobs.appId, appIds)];
    if (state && statuses.includes(state as (typeof statuses)[number])) {
      conditions.push(eq(schema.jobs.status, state as (typeof statuses)[number]));
    }
    if (queue) conditions.push(eq(schema.jobs.queueName, queue));
    if (search) conditions.push(ilike(schema.jobs.name, `%${search}%`));

    const where = and(...conditions);

    const [totalRes] = await db.select({ count: count() }).from(schema.jobs).where(where);
    const total = Number(totalRes?.count ?? 0);

    const jobs = await db
      .select()
      .from(schema.jobs)
      .where(where)
      .orderBy(desc(schema.jobs.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return Response.json({ jobs, total, page, pages: Math.ceil(total / pageSize) });
  } catch {
    return Response.json({ jobs: [], total: 0, page: 1, pages: 0 });
  }
}
