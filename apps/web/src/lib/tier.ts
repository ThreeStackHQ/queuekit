import type { Workspace } from "@queuekit/db";

// ─── Plan Limits ─────────────────────────────────────────────────────────────

export interface PlanLimits {
  maxApps: number;
  maxQueuesPerApp: number;
  retentionDays: number;
  name: string;
  price: number; // USD/mo
}

export function getPlanLimits(plan: Workspace["plan"]): PlanLimits {
  switch (plan) {
    case "free":
      return {
        name: "Free",
        price: 0,
        maxApps: 1,
        maxQueuesPerApp: 2,
        retentionDays: 1,
      };
    case "indie":
      return {
        name: "Indie",
        price: 9,
        maxApps: 5,
        maxQueuesPerApp: Infinity,
        retentionDays: 7,
      };
    case "pro":
      return {
        name: "Pro",
        price: 19,
        maxApps: Infinity,
        maxQueuesPerApp: Infinity,
        retentionDays: 30,
      };
  }
}

export function canCreateApp(
  workspace: { plan: Workspace["plan"] },
  currentAppCount: number
): boolean {
  const limits = getPlanLimits(workspace.plan);
  if (limits.maxApps === Infinity) return true;
  return currentAppCount < limits.maxApps;
}

export function getRetentionDays(plan: Workspace["plan"]): number {
  return getPlanLimits(plan).retentionDays;
}

export function planFromPriceId(priceId: string): Workspace["plan"] | null {
  if (priceId === process.env.STRIPE_INDIE_PRICE_ID) return "indie";
  if (priceId === process.env.STRIPE_PRO_PRICE_ID) return "pro";
  return null;
}
