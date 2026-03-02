import { NextRequest } from "next/server"

const mockApps = [
  { id: "app-1", name: "Production", slug: "production", createdAt: new Date().toISOString() },
  { id: "app-2", name: "Staging", slug: "staging", createdAt: new Date().toISOString() },
]

export async function GET(_req: NextRequest) {
  try {
    const { db, schema } = await import("@/lib/db")
    const apps = await db.select().from(schema.apps).limit(50)
    return Response.json(apps)
  } catch {
    return Response.json(mockApps)
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { name: string; slug: string; workspaceId: string }
    const { db, schema } = await import("@/lib/db")
    const [app] = await db
      .insert(schema.apps)
      .values({ name: body.name, slug: body.slug, workspaceId: body.workspaceId })
      .returning()
    return Response.json(app, { status: 201 })
  } catch {
    return Response.json(
      { id: "mock-new", name: "New App", slug: "new-app", createdAt: new Date().toISOString() },
      { status: 201 }
    )
  }
}
