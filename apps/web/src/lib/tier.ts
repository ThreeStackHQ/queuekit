/**
 * Subscription tier limits for QueueKit plans.
 * Enforced at /api/v1/ingest and in the dashboard.
 */

export type Plan = "free" | "indie" | "pro";

export interface TierLimits {
  /** Max number of apps per workspace */
  maxApps: number;
  /** Max number of queues tracked per app */
  maxQueues: number;
  /** Max ingest requests per minute */
  ingestRatePerMin: number;
  /** Job retention in days */
  jobRetentionDays: number;
  /** Alert rules per workspace */
  maxAlertRules: number;
}

export const TIER_LIMITS: Record<Plan, TierLimits> = {
  free: {
    maxApps: 1,
    maxQueues: 5,
    ingestRatePerMin: 10,
    jobRetentionDays: 1,
    maxAlertRules: 2,
  },
  indie: {
    maxApps: 5,
    maxQueues: 25,
    ingestRatePerMin: 60,
    jobRetentionDays: 7,
    maxAlertRules: 10,
  },
  pro: {
    maxApps: 20,
    maxQueues: 100,
    ingestRatePerMin: 300,
    jobRetentionDays: 30,
    maxAlertRules: 50,
  },
};

export function getTierLimits(plan: Plan): TierLimits {
  return TIER_LIMITS[plan] ?? TIER_LIMITS.free;
}

/** Stripe Price IDs — set via env vars in production */
export const STRIPE_PRICES: Record<Exclude<Plan, "free">, string> = {
  indie: process.env.STRIPE_PRICE_INDIE ?? "price_indie_placeholder",
  pro: process.env.STRIPE_PRICE_PRO ?? "price_pro_placeholder",
};
