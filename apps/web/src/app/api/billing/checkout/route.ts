export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { workspaces, subscriptions, users } from "@queuekit/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/session";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-04-10",
});

const checkoutSchema = z.object({
  plan: z.enum(["indie", "pro"]),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  let body: z.infer<typeof checkoutSchema>;
  try {
    body = checkoutSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", issues: err.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const priceId =
    body.plan === "indie"
      ? process.env.STRIPE_INDIE_PRICE_ID!
      : process.env.STRIPE_PRO_PRICE_ID!;

  // Get user email for Stripe
  const user = await db.query.users.findFirst({
    where: eq(users.id, auth.userId),
    columns: { email: true, name: true },
  });

  // Check existing subscription for customer ID
  const existingSub = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.workspaceId, auth.workspaceId),
    columns: { stripeCustomerId: true },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    customer: existingSub?.stripeCustomerId ?? undefined,
    customer_email: existingSub ? undefined : (user?.email ?? undefined),
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/dashboard/billing?success=1`,
    cancel_url: `${appUrl}/dashboard/billing?canceled=1`,
    metadata: {
      workspaceId: auth.workspaceId,
      plan: body.plan,
    },
    subscription_data: {
      metadata: {
        workspaceId: auth.workspaceId,
      },
    },
  });

  return NextResponse.json({ url: session.url });
}
