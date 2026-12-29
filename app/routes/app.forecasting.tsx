import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { requirePlanAccess } from "../services/plan.server";
import { UpgradePrompt } from "../components/UpgradePrompt";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const { allowed, currentPlan } = await requirePlanAccess(shop.id, "BUSINESS", admin);
  if (!allowed) {
    return { allowed: false as const, currentPlan, forecasts: [] };
  }

  const forecasts = await prisma.forecastRecord.findMany({
    where: { shopId: shop.id },
    include: {
      product: true,
      variant: true,
    },
    orderBy: [{ estimatedDaysLeft: "asc" }, { recommendedRestockQty: "desc" }],
    take: 100,
  });

  return { allowed: true as const, currentPlan, forecasts };
};

export default function ForecastingPage() {
  const { allowed, currentPlan, forecasts } = useLoaderData<typeof loader>();

  if (!allowed) {
    return (
      <s-page heading="Inventory Forecasting">
        <UpgradePrompt
          featureName="Inventory Forecasting"
          requiredPlan="BUSINESS"
          currentPlan={currentPlan}
        />
      </s-page>
    );
  }

  return (
    <s-page heading="Inventory Forecasting">
      <s-banner tone="info">
        Forecasts are shop-wide estimates (location-level sales attribution is not assumed):{" "}
        <strong>Avg Daily Sales</strong> = 30-day units sold ÷ 30;{" "}
        <strong>Est. Days Left</strong> = current available stock ÷ Avg Daily Sales;{" "}
        <strong>Recommended Restock (30d)</strong> = max(0, ceil(Avg Daily Sales × 30 − current stock)).
      </s-banner>

      <s-section heading={`Restock Predictions (${forecasts.length})`}>
        {forecasts.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No forecasts available yet</s-heading>
              <s-text tone="neutral">
                Sync your products on the Inventory page and orders on the Demand Insights page to generate restock predictions.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header format="numeric">Current Stock</s-table-header>
                <s-table-header format="numeric">Avg Daily Sales</s-table-header>
                <s-table-header format="numeric">Est. Days Left</s-table-header>
                <s-table-header format="numeric">Recommended Restock (30d)</s-table-header>
                <s-table-header>Trend</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {forecasts.map((f) => (
                  <s-table-row key={f.id}>
                    <s-table-cell>
                      {f.product.title}
                      {f.variant.title !== "Default Title"
                        ? ` (${f.variant.title})`
                        : ""}
                    </s-table-cell>
                    <s-table-cell>{f.currentStock}</s-table-cell>
                    <s-table-cell>{f.averageDailySales.toFixed(2)}</s-table-cell>
                    <s-table-cell>
                      {f.estimatedDaysLeft !== null ? (
                        <s-badge
                          tone={
                            f.estimatedDaysLeft <= 7
                              ? "critical"
                              : f.estimatedDaysLeft <= 14
                                ? "warning"
                                : "success"
                          }
                        >
                          {f.estimatedDaysLeft} days
                        </s-badge>
                      ) : (
                        "—"
                      )}
                    </s-table-cell>
                    <s-table-cell>
                      {f.recommendedRestockQty > 0
                        ? `+${f.recommendedRestockQty} units`
                        : "Sufficient"}
                    </s-table-cell>
                    <s-table-cell>{f.demandTrend}</s-table-cell>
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
