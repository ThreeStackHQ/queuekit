import { NextRequest } from "next/server"

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  // Stub — in production this would trigger BullMQ retry via agent
  return Response.json({ success: true, jobId: params.id, message: "Job queued for retry" })
}
