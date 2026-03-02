import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { workspaces } from "@queuekit/db";
import { eq } from "drizzle-orm";
import crypto from "crypto";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  // Find workspace by HMAC token
  const allWorkspaces = await db.query.workspaces.findMany({
    columns: { id: true, emailDigestEnabled: true },
  });

  const workspace = allWorkspaces.find((w) => {
    const expected = crypto
      .createHmac("sha256", process.env.AUTH_SECRET ?? "queuekit")
      .update(w.id)
      .digest("hex");
    return expected === token;
  });

  if (!workspace) {
    return NextResponse.json({ error: "Invalid token" }, { status: 404 });
  }

  if (!workspace.emailDigestEnabled) {
    return new NextResponse(unsubscribeHtml("already"), {
      headers: { "Content-Type": "text/html" },
    });
  }

  await db
    .update(workspaces)
    .set({ emailDigestEnabled: false })
    .where(eq(workspaces.id, workspace.id));

  return new NextResponse(unsubscribeHtml("success"), {
    headers: { "Content-Type": "text/html" },
  });
}

function unsubscribeHtml(status: "success" | "already"): string {
  const message =
    status === "success"
      ? "You've been unsubscribed from QueueKit weekly digests."
      : "You're already unsubscribed.";

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Unsubscribed</title></head>
<body style="margin:0;padding:0;background:#030712;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
  <div style="text-align:center;padding:40px;">
    <div style="font-size:48px;margin-bottom:16px;">✅</div>
    <h1 style="color:white;font-size:24px;margin:0 0 8px;">${message}</h1>
    <p style="color:#6b7280;margin:0 0 24px;">You won't receive weekly digests anymore.</p>
    <a href="${process.env.NEXT_PUBLIC_APP_URL ?? "https://queuekit.threestack.io"}/dashboard/settings"
       style="color:#10b981;text-decoration:underline;font-size:14px;">
      Re-enable in settings
    </a>
  </div>
</body>
</html>
  `.trim();
}
