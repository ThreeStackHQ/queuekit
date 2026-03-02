import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  const session = await auth();
  const { pathname } = request.nextUrl;

  // Protect dashboard pages — redirect to sign-in
  if (pathname.startsWith("/dashboard")) {
    if (!session) {
      const signInUrl = new URL("/auth/signin", request.url);
      signInUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(signInUrl);
    }
    return NextResponse.next();
  }

  // Protect API routes — return 401 JSON for unauthenticated requests
  if (pathname.startsWith("/api/")) {
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  /**
   * Matcher covers:
   *   /dashboard/* — all dashboard pages
   *   /api/* — all API routes EXCEPT:
   *     /api/auth/*       — NextAuth handlers (handles its own session)
   *     /api/v1/ingest    — API-key authenticated, not session-based
   *     /api/webhooks/*   — Stripe webhook (verified by signature)
   *     /api/cron/*       — Cron jobs (verified by CRON_SECRET header)
   */
  matcher: [
    "/dashboard/:path*",
    "/api/((?!auth|v1/ingest|webhooks|cron).*)(.+)?",
  ],
};
