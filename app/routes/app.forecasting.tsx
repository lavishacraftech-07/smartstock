import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const forecasts = await prisma.forecastRecord.findMany({
    where: { shopId: shop.id },
    include: {
      product: true,
      variant: true,
    },
    orderBy: [{ estimatedDaysLeft: "asc" }, { recommendedRestockQty: "desc" }],
    take: 100,
  });

  return { forecasts };
};

export default function ForecastingPage() {
  const { forecasts } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Inventory Forecasting">
      <s-banner tone="info">
        Forecasts are rule-based predictions calculated from your last 30 days of Shopify sales velocity and should be used as planning estimates rather than guaranteed outcomes.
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
