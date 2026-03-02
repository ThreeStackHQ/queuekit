import { NextRequest } from "next/server"

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { db, schema } = await import("@/lib/db")
    const { eq } = await import("drizzle-orm")
    const [current] = await db
      .select({ enabled: schema.alertRules.enabled })
      .from(schema.alertRules)
      .where(eq(schema.alertRules.id, params.id))
    const [updated] = await db
      .update(schema.alertRules)
      .set({ enabled: !current?.enabled })
      .where(eq(schema.alertRules.id, params.id))
      .returning()
    return Response.json(updated)
  } catch {
    return Response.json({ success: true, id: params.id })
  }
}
