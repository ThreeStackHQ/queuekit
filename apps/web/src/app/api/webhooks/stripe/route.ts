export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { workspaces, subscriptions } from "@queuekit/db";
import { eq } from "drizzle-orm";
import { planFromPriceId } from "@/lib/tier";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-04-10",
});

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("[Stripe] Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      await handleCheckoutCompleted(session);
      break;
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      await handleSubscriptionUpdated(sub);
      break;
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      await handleSubscriptionDeleted(sub);
      break;
    }
    default:
      // Ignore unhandled events
      break;
  }

  return NextResponse.json({ received: true });
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const workspaceId = session.metadata?.workspaceId;
  const plan = session.metadata?.plan as "indie" | "pro" | undefined;

  if (!workspaceId || !plan) return;

  // Retrieve full subscription from Stripe
  const stripeSubId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
  const stripeCustomerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id;

  if (!stripeSubId || !stripeCustomerId) return;

  const stripeSub = await getStripe().subscriptions.retrieve(stripeSubId);
  const currentPeriodEnd = new Date(stripeSub.current_period_end * 1000);

  // Upsert subscription
  await db
    .insert(subscriptions)
    .values({
      workspaceId,
      stripeCustomerId,
      stripeSubscriptionId: stripeSubId,
      status: stripeSub.status,
      currentPeriodEnd,
    })
    .onConflictDoUpdate({
      target: subscriptions.workspaceId,
      set: {
        stripeCustomerId,
        stripeSubscriptionId: stripeSubId,
        status: stripeSub.status,
        currentPeriodEnd,
      },
    });

  // Update workspace plan
  await db
    .update(workspaces)
    .set({ plan, updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId));
}

async function handleSubscriptionUpdated(stripeSub: Stripe.Subscription) {
  const workspaceId = stripeSub.metadata?.workspaceId;
  if (!workspaceId) return;

  const priceId = stripeSub.items.data[0]?.price.id;
  const plan = priceId ? planFromPriceId(priceId) : null;
  const currentPeriodEnd = new Date(stripeSub.current_period_end * 1000);

  await db
    .update(subscriptions)
    .set({
      status: stripeSub.status,
      currentPeriodEnd,
      cancelAtPeriodEnd: stripeSub.cancel_at_period_end,
    })
    .where(eq(subscriptions.workspaceId, workspaceId));

  if (plan) {
    await db
      .update(workspaces)
      .set({ plan, updatedAt: new Date() })
      .where(eq(workspaces.id, workspaceId));
  }
}

async function handleSubscriptionDeleted(stripeSub: Stripe.Subscription) {
  const workspaceId = stripeSub.metadata?.workspaceId;
  if (!workspaceId) return;

  await db
    .update(subscriptions)
    .set({ status: "canceled" })
    .where(eq(subscriptions.workspaceId, workspaceId));

  // Downgrade to free
  await db
    .update(workspaces)
    .set({ plan: "free", updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId));
}
