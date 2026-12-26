import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import type { PlanKey } from "../config/plans";

function mapSubscriptionNameToPlanKey(name: string): PlanKey {
  const upper = name.toUpperCase();
  if (upper.includes("BUSINESS")) return "BUSINESS";
  if (upper.includes("PRO")) return "PRO";
  return "FREE";
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop: shopDomain, payload } = await authenticate.webhook(request);

  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop) {
    return new Response();
  }

  const sub = payload?.app_subscription;
  const shopifySubscriptionId: string | undefined = sub?.admin_graphql_api_id;
  const status: string | undefined = sub?.status?.toUpperCase();
  const name: string = sub?.name ?? "";

  if (!shopifySubscriptionId || !status) {
    return new Response();
  }

  const planName = mapSubscriptionNameToPlanKey(name);

  if (status === "ACTIVE") {
    await prisma.appSubscription.upsert({
      where: { shopifySubscriptionId },
      update: {
        shopId: shop.id,
        planName,
        status: "ACTIVE",
      },
      create: {
        shopId: shop.id,
        shopifySubscriptionId,
        planName,
        status: "ACTIVE",
      },
    });
    return new Response();
  }

  // Only update the matching subscription record so unrelated active subscriptions are never downgraded
  if (["CANCELLED", "EXPIRED", "DECLINED", "FROZEN"].includes(status)) {
    await prisma.appSubscription.updateMany({
      where: {
        shopId: shop.id,
        shopifySubscriptionId,
      },
      data: {
        status,
      },
    });
  }

  return new Response();
};
