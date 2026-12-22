import prisma from "../db.server";
import { PRICING_PLANS, type BillingInterval, type PlanKey } from "../config/plans";

interface AdminGraphQLClient {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

const ACTIVE_SUBSCRIPTIONS_QUERY = `#graphql
  query SmartStockActiveSubscriptions {
    currentAppInstallation {
      activeSubscriptions {
        id
        name
        status
        currentPeriodEnd
      }
    }
  }
`;

const CREATE_SUBSCRIPTION_MUTATION = `#graphql
  mutation SmartStockCreateSubscription(
    $name: String!
    $returnUrl: URL!
    $test: Boolean!
    $lineItems: [AppSubscriptionLineItemInput!]!
  ) {
    appSubscriptionCreate(
      name: $name
      returnUrl: $returnUrl
      test: $test
      lineItems: $lineItems
    ) {
      userErrors {
        field
        message
      }
      confirmationUrl
      appSubscription {
        id
        status
      }
    }
  }
`;

function mapSubscriptionNameToPlanKey(name: string): PlanKey {
  const upper = name.toUpperCase();
  if (upper.includes("BUSINESS")) return "BUSINESS";
  if (upper.includes("PRO")) return "PRO";
  return "FREE";
}

export async function syncActiveSubscriptionFromShopify(
  admin: AdminGraphQLClient,
  shopId: string,
): Promise<PlanKey> {
  try {
    const res = await admin.graphql(ACTIVE_SUBSCRIPTIONS_QUERY);
    const json = (await res.json()) as any;
    const subs = json.data?.currentAppInstallation?.activeSubscriptions ?? [];
    const active = subs.find((s: any) => s.status === "ACTIVE");

    if (!active) {
      await prisma.appSubscription.updateMany({
        where: { shopId, status: "ACTIVE" },
        data: { status: "CANCELLED" },
      });
      return "FREE";
    }

    const planKey = mapSubscriptionNameToPlanKey(active.name ?? "");
    await prisma.appSubscription.upsert({
      where: { shopifySubscriptionId: active.id },
      update: {
        planName: planKey,
        status: "ACTIVE",
        currentPeriodEnd: active.currentPeriodEnd
          ? new Date(active.currentPeriodEnd)
          : null,
      },
      create: {
        shopId,
        shopifySubscriptionId: active.id,
        planName: planKey,
        status: "ACTIVE",
        currentPeriodEnd: active.currentPeriodEnd
          ? new Date(active.currentPeriodEnd)
          : null,
      },
    });

    return planKey;
  } catch {
    const existing = await prisma.appSubscription.findFirst({
      where: { shopId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: { planName: true },
    });
    return (existing?.planName as PlanKey) || "FREE";
  }
}

export async function createShopifySubscription(
  admin: AdminGraphQLClient,
  planKey: PlanKey,
  interval: BillingInterval,
  returnUrl: string,
): Promise<string> {
  const plan = PRICING_PLANS.find((p) => p.key === planKey);
  if (!plan || plan.key === "FREE") {
    throw new Error("Cannot create a paid subscription for the Free plan.");
  }

  const amount = interval === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
  const shopifyInterval = interval === "yearly" ? "ANNUAL" : "EVERY_30_DAYS";
  const subscriptionName = `SmartStock ${plan.name} (${interval === "yearly" ? "Yearly" : "Monthly"})`;

  const res = await admin.graphql(CREATE_SUBSCRIPTION_MUTATION, {
    variables: {
      name: subscriptionName,
      returnUrl,
      test: process.env.NODE_ENV !== "production",
      lineItems: [
        {
          plan: {
            appRecurringPricingDetails: {
              price: { amount, currencyCode: "USD" },
              interval: shopifyInterval,
            },
          },
        },
      ],
    },
  });

  const json = (await res.json()) as any;
  if (json.errors?.length) {
    throw new Error(json.errors.map((e: any) => e.message).join("; "));
  }

  const result = json.data?.appSubscriptionCreate;
  const userErrors = result?.userErrors ?? [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((e: any) => e.message).join("; "));
  }

  if (!result?.confirmationUrl) {
    throw new Error("Shopify did not return a billing confirmation URL.");
  }

  return result.confirmationUrl;
}
