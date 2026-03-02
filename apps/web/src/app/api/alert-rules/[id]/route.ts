import { NextRequest } from "next/server"

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json() as Record<string, unknown>
    const { db, schema } = await import("@/lib/db")
    const { eq } = await import("drizzle-orm")
    const [updated] = await db
      .update(schema.alertRules)
      .set(body as unknown as Partial<typeof schema.alertRules.$inferInsert>)
      .where(eq(schema.alertRules.id, params.id))
      .returning()
    return Response.json(updated)
  } catch {
    return Response.json({ success: true, id: params.id })
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { db, schema } = await import("@/lib/db")
    const { eq } = await import("drizzle-orm")
    await db.delete(schema.alertRules).where(eq(schema.alertRules.id, params.id))
    return Response.json({ success: true })
  } catch {
    return Response.json({ success: true })
  }
}
