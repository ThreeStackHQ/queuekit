import { NextRequest } from "next/server"

export async function POST(
  _req: NextRequest,
  { params }: { params: { name: string } }
) {
  // Stub — in production this would communicate with the agent via Redis/BullMQ
  return Response.json({ success: true, queueName: params.name, action: "paused" })
}
