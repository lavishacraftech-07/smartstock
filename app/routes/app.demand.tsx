import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { syncShopOrders } from "../services/analytics.server";
import { requirePlanAccess } from "../services/plan.server";
import { UpgradePrompt } from "../components/UpgradePrompt";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const { allowed, currentPlan } = await requirePlanAccess(shop.id, "PRO", admin);
  if (!allowed) {
    return { allowed: false as const, currentPlan, insights: [] };
  }

  const insights = await prisma.demandInsight.findMany({
    where: { shopId: shop.id },
    include: {
      product: true,
      variant: true,
    },
    orderBy: { totalUnitsSold: "desc" },
    take: 50,
  });

  return { allowed: true as const, currentPlan, insights };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const { allowed } = await requirePlanAccess(shop.id, "PRO", admin);
  if (!allowed) {
    throw new Response("Pro plan required for Demand Insights.", { status: 403 });
  }

  try {
    const result = await syncShopOrders(admin, shop.id);
    return { synced: true, error: null, ...result };
  } catch (err: any) {
    return {
      synced: false,
      error: err?.message ?? "Failed to sync orders from Shopify.",
      syncedOrders: 0,
    };
  }
};

function trendTone(trend: string) {
  switch (trend) {
    case "INCREASING":
      return "success";
    case "DECREASING":
      return "critical";
    default:
      return "info";
  }
}

export default function DemandPage() {
  const { allowed, currentPlan, insights } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSyncing = navigation.state === "submitting";

  if (!allowed) {
    return (
      <s-page heading="Customer Demand Insights">
        <UpgradePrompt
          featureName="Customer Demand Insights"
          requiredPlan="PRO"
          currentPlan={currentPlan}
        />
      </s-page>
    );
  }

  return (
    <s-page heading="Customer Demand Insights">
      <Form method="post" slot="primary-action">
        <s-button type="submit" variant="primary" disabled={isSyncing}>
          {isSyncing ? "Syncing Orders..." : "Sync Orders & Recalculate"}
        </s-button>
      </Form>

      {actionData?.error && (
        <s-banner tone="critical">
          Order sync failed: {actionData.error}
        </s-banner>
      )}

      {actionData?.synced && (
        <s-banner tone="success">
          Synced {actionData.syncedOrders} recent orders and recalculated demand insights.
        </s-banner>
      )}

      <s-section heading={`Top Demanded Products (Last 30 Days) — ${insights.length}`}>
        {insights.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No demand insights yet</s-heading>
              <s-text tone="neutral">
                Click "Sync Orders & Recalculate" to analyze your Shopify order history.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header>SKU</s-table-header>
                <s-table-header format="numeric">Units Sold (30d)</s-table-header>
                <s-table-header format="numeric">Orders</s-table-header>
                <s-table-header format="numeric">Avg / Day</s-table-header>
                <s-table-header>Demand Trend</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {insights.map((item) => (
                  <s-table-row key={item.id}>
                    <s-table-cell>
                      {item.product.title}
                      {item.variant && item.variant.title !== "Default Title"
                        ? ` (${item.variant.title})`
                        : ""}
                    </s-table-cell>
                    <s-table-cell>{item.variant?.sku ?? "—"}</s-table-cell>
                    <s-table-cell>{item.totalUnitsSold}</s-table-cell>
                    <s-table-cell>{item.orderCount}</s-table-cell>
                    <s-table-cell>{item.salesFrequency.toFixed(2)}</s-table-cell>
                    <s-table-cell>
                      <s-badge tone={trendTone(item.demandTrend)}>
                        {item.demandTrend}
                      </s-badge>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-box>
        )}
      </s-section>
    </s-page>
  );
}
