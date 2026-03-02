export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { apps, workspaces } from "@queuekit/db";
import { eq, count } from "drizzle-orm";
import { requireAuth } from "@/lib/session";
import { canCreateApp } from "@/lib/tier";
import { nanoid } from "nanoid";

const createAppSchema = z.object({
  name: z.string().min(1).max(64),
  redisUrlEncrypted: z.string().optional(),
});

// ─── GET /api/apps ────────────────────────────────────────────────────────────

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const allApps = await db.query.apps.findMany({
    where: eq(apps.workspaceId, auth.workspaceId),
    orderBy: (a, { desc }) => [desc(a.createdAt)],
  });

  return NextResponse.json({ apps: allApps });
}

// ─── POST /api/apps ───────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof createAppSchema>;
  try {
    body = createAppSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", issues: err.issues },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Check workspace plan limits
  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.id, auth.workspaceId),
    columns: { plan: true },
  });

  if (!workspace) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const [appCountRow] = await db
    .select({ count: count() })
    .from(apps)
    .where(eq(apps.workspaceId, auth.workspaceId));

  const appCount = appCountRow?.count ?? 0;

  if (!canCreateApp(workspace, appCount)) {
    return NextResponse.json(
      {
        error: "App limit reached for your plan. Upgrade to create more apps.",
        plan: workspace.plan,
      },
      { status: 403 }
    );
  }

  // Generate unique slug from name
  const baseSlug = body.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const slug = `${baseSlug}-${nanoid(6)}`;

  const [app] = await db
    .insert(apps)
    .values({
      workspaceId: auth.workspaceId,
      name: body.name,
      slug,
      redisUrlEncrypted: body.redisUrlEncrypted ?? null,
    })
    .returning();

  return NextResponse.json({ app }, { status: 201 });
}
