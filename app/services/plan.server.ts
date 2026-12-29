import prisma from "../db.server";
import type { PlanKey } from "../config/plans";
import { syncActiveSubscriptionFromShopify } from "./billing.server";

interface AdminGraphQLClient {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

const PLAN_RANK: Record<PlanKey, number> = {
  FREE: 0,
  PRO: 1,
  BUSINESS: 2,
};

/**
 * Reads the active subscription for a shop from AppSubscription.
 * Defaults to "FREE" when no active subscription exists.
 */
export async function getShopPlan(shopId: string): Promise<PlanKey> {
  if (
    process.env.NODE_ENV !== "production" &&
    (process.env.SMARTSTOCK_DEV_PLAN === "PRO" ||
      process.env.SMARTSTOCK_DEV_PLAN === "BUSINESS")
  ) {
    return process.env.SMARTSTOCK_DEV_PLAN;
  }

  const active = await prisma.appSubscription.findFirst({
    where: { shopId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { planName: true },
  });

  const plan = (active?.planName?.toUpperCase() as PlanKey) || "FREE";
  return plan in PLAN_RANK ? plan : "FREE";
}

export function hasPlanAccess(
  currentPlan: PlanKey,
  requiredPlan: PlanKey,
): boolean {
  return PLAN_RANK[currentPlan] >= PLAN_RANK[requiredPlan];
}

export async function requirePlanAccess(
  shopId: string,
  requiredPlan: PlanKey,
  admin?: AdminGraphQLClient,
): Promise<{ allowed: boolean; currentPlan: PlanKey }> {
  const currentPlan =
    process.env.NODE_ENV !== "production" &&
    (process.env.SMARTSTOCK_DEV_PLAN === "PRO" ||
      process.env.SMARTSTOCK_DEV_PLAN === "BUSINESS")
      ? process.env.SMARTSTOCK_DEV_PLAN
      : admin
        ? await syncActiveSubscriptionFromShopify(admin, shopId)
        : await getShopPlan(shopId);

  return {
    allowed: hasPlanAccess(currentPlan, requiredPlan),
    currentPlan,
  };
}
