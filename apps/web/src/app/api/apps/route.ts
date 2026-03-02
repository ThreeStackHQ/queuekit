import { NextRequest } from "next/server";
import { z } from "zod";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";
import { generateApiKey } from "@/lib/apiKey";

// ── Zod schemas ───────────────────────────────────────────────────────────────

const CreateAppSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens"),
});

// ── GET /api/apps ─────────────────────────────────────────────────────────────

export async function GET(_req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");
    // IDOR: only return apps owned by the authenticated user's workspace
    const apps = await db
      .select()
      .from(schema.apps)
      .where(eq(schema.apps.workspaceId, auth.workspaceId))
      .limit(50);
    return Response.json(apps);
  } catch {
    return Response.json([], { status: 200 });
  }
}

// ── POST /api/apps ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  // Validate input
  let body: z.infer<typeof CreateAppSchema>;
  try {
    const raw = await req.json() as unknown;
    body = CreateAppSchema.parse(raw);
  } catch (err) {
    return Response.json({ error: "Invalid input", details: String(err) }, { status: 400 });
  }

  try {
    const { db, schema } = await import("@/lib/db");

    // Generate API key (256-bit entropy)
    const { raw: apiKey, hash: apiKeyHash } = generateApiKey();

    // Insert app — always scoped to the authenticated user's workspace (IDOR prevention)
    const [app] = await db
      .insert(schema.apps)
      .values({
        name: body.name,
        slug: body.slug,
        workspaceId: auth.workspaceId,
      })
      .returning();

    // Store the API key hash on the workspace
    // (workspaces table holds the single apiKeyHash; rotating it invalidates old key)
    const { eq } = await import("drizzle-orm");
    await db
      .update(schema.workspaces)
      .set({ apiKeyHash })
      .where(eq(schema.workspaces.id, auth.workspaceId));

    // Return app + raw API key (shown once only)
    return Response.json({ ...app, apiKey }, { status: 201 });
  } catch (err) {
    console.error("[apps POST] error:", err);
    return Response.json({ error: "Failed to create app" }, { status: 500 });
  }
}
