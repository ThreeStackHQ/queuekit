import { NextRequest } from "next/server";
import { z } from "zod";
import Stripe from "stripe";
import { requireSessionAndWorkspace } from "@/lib/requireAuth";
import { checkRateLimit, LIMITS } from "@/lib/rateLimit";
import { STRIPE_PRICES } from "@/lib/tier";

const CheckoutSchema = z.object({
  plan: z.enum(["indie", "pro"]),
});

export async function POST(req: NextRequest) {
  const auth = await requireSessionAndWorkspace();
  if (!auth.ok) return auth.response;

  // Rate limit: prevent checkout abuse
  const allowed = checkRateLimit(`billing:${auth.userId}`, LIMITS.billing.limit, LIMITS.billing.windowMs);
  if (!allowed) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: z.infer<typeof CheckoutSchema>;
  try {
    const raw = await req.json() as unknown;
    body = CheckoutSchema.parse(raw);
  } catch (err) {
    return Response.json({ error: "Invalid input", details: String(err) }, { status: 400 });
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-04-10" });

    const priceId = STRIPE_PRICES[body.plan];
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://queuekit.threestack.io";

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/dashboard/settings?upgraded=1`,
      cancel_url: `${baseUrl}/dashboard/settings?cancelled=1`,
      metadata: { workspaceId: auth.workspaceId },
    });

    return Response.json({ url: session.url }, { status: 200 });
  } catch (err) {
    console.error("[billing/checkout] Stripe error:", err);
    return Response.json({ error: "Failed to create checkout session" }, { status: 500 });
  }
}
