import { NextRequest } from "next/server";
import Stripe from "stripe";

/**
 * Stripe Webhook Handler
 *
 * SEC: Uses raw body buffer for signature verification (NOT req.json()).
 * Parsing JSON before constructEvent would break signature validation.
 */
export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return Response.json({ error: "Missing stripe-signature header" }, { status: 400 });
  }

  // Read raw body as ArrayBuffer, then convert to Buffer (required for Stripe sig verification)
  const rawBody = await req.arrayBuffer();
  const bodyBuffer = Buffer.from(rawBody);

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: "2024-04-10" });

  let event: Stripe.Event;
  try {
    // SEC: constant-time signature verification using raw body
    event = stripe.webhooks.constructEvent(bodyBuffer, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    console.error("[stripe webhook] Signature verification failed:", err);
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const { db, schema } = await import("@/lib/db");
    const { eq } = await import("drizzle-orm");

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const workspaceId = session.metadata?.workspaceId;
        const subscriptionId = session.subscription as string;
        const customerId = session.customer as string;

        if (!workspaceId || !subscriptionId) break;

        // Retrieve subscription to get the plan
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const priceId = subscription.items.data[0]?.price.id ?? "";

        // Map price ID to plan
        const plan = resolvePlan(priceId);

        // Update workspace plan + store Stripe IDs
        await db
          .update(schema.workspaces)
          .set({ plan, stripeCustomerId: customerId, stripeSubscriptionId: subscriptionId })
          .where(eq(schema.workspaces.id, workspaceId));

        // Upsert subscription record
        await db
          .insert(schema.subscriptions)
          .values({
            workspaceId,
            stripeCustomerId: customerId,
            stripeSubscriptionId: subscriptionId,
            plan,
            currentPeriodEnd: subscription.current_period_end
              ? new Date(subscription.current_period_end * 1000)
              : null,
          })
          .onConflictDoUpdate({
            target: schema.subscriptions.workspaceId,
            set: {
              plan,
              stripeSubscriptionId: subscriptionId,
              currentPeriodEnd: subscription.current_period_end
                ? new Date(subscription.current_period_end * 1000)
                : null,
              cancelAtPeriodEnd: false,
            },
          });

        console.log(`[stripe webhook] Workspace ${workspaceId} upgraded to ${plan}`);
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = sub.customer as string;

        // Find workspace by Stripe customer ID
        const [workspace] = await db
          .select({ id: schema.workspaces.id })
          .from(schema.workspaces)
          .where(eq(schema.workspaces.stripeCustomerId, customerId))
          .limit(1);

        if (!workspace) break;

        const plan =
          event.type === "customer.subscription.deleted"
            ? "free"
            : resolvePlan(sub.items.data[0]?.price.id ?? "");

        await db
          .update(schema.workspaces)
          .set({ plan })
          .where(eq(schema.workspaces.id, workspace.id));

        // Update subscription record
        if (event.type === "customer.subscription.deleted") {
          await db
            .update(schema.subscriptions)
            .set({ plan: "free", cancelAtPeriodEnd: true })
            .where(eq(schema.subscriptions.workspaceId, workspace.id));
        } else {
          await db
            .update(schema.subscriptions)
            .set({
              plan,
              cancelAtPeriodEnd: sub.cancel_at_period_end,
              currentPeriodEnd: sub.current_period_end
                ? new Date(sub.current_period_end * 1000)
                : null,
            })
            .where(eq(schema.subscriptions.workspaceId, workspace.id));
        }

        console.log(`[stripe webhook] Workspace ${workspace.id} plan → ${plan}`);
        break;
      }

      default:
        // Unhandled event type — log and return 200 to avoid retries
        console.log(`[stripe webhook] Unhandled event: ${event.type}`);
    }

    return Response.json({ received: true });
  } catch (err) {
    console.error("[stripe webhook] Handler error:", err);
    return Response.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}

function resolvePlan(priceId: string): "free" | "indie" | "pro" {
  if (priceId === (process.env.STRIPE_PRICE_INDIE ?? "price_indie_placeholder")) return "indie";
  if (priceId === (process.env.STRIPE_PRICE_PRO ?? "price_pro_placeholder")) return "pro";
  return "free";
}
