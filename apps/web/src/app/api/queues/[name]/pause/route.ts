import { NextRequest } from "next/server";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";

export async function POST(
  _req: NextRequest,
  { params }: { params: { name: string } }
) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  // Stub — in production this would communicate with the agent via Redis/BullMQ
  return Response.json({ success: true, queueName: params.name, action: "paused" });
}
