import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { StatCard } from "../components/StatCard";
import { StockDistributionBar } from "../components/StockDistributionBar";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const [
    totalProducts,
    stockAggregate,
    inStockCount,
    lowStockCount,
    outOfStockCount,
    overstockedCount,
    deadStockCount,
    activeAlertsCount,
    fastMoving,
    slowMoving,
  ] = await Promise.all([
    prisma.product.count({ where: { shopId: shop.id } }),
    prisma.inventoryRecord.aggregate({
      where: { shopId: shop.id },
      _sum: { availableQuantity: true },
    }),
    prisma.inventoryRecord.count({
      where: { shopId: shop.id, stockStatus: "IN_STOCK" },
    }),
    prisma.inventoryRecord.count({
      where: { shopId: shop.id, stockStatus: "LOW_STOCK" },
    }),
    prisma.inventoryRecord.count({
      where: { shopId: shop.id, stockStatus: "OUT_OF_STOCK" },
    }),
    prisma.inventoryRecord.count({
      where: { shopId: shop.id, stockStatus: "OVERSTOCKED" },
    }),
    prisma.deadStockRecord.count({ where: { shopId: shop.id } }),
    prisma.inventoryAlert.count({
      where: { shopId: shop.id, isResolved: false },
    }),
    prisma.demandInsight.findMany({
      where: { shopId: shop.id },
      include: { product: true },
      orderBy: { totalUnitsSold: "desc" },
      take: 5,
    }),
    prisma.deadStockRecord.findMany({
      where: { shopId: shop.id },
      include: { product: true },
      orderBy: { daysSinceLastSale: "desc" },
      take: 5,
    }),
  ]);

  return {
    shopDomain: shop.shopDomain,
    lastSyncedAt: shop.lastSyncedAt,
    stats: {
      totalProducts,
      totalStockUnits: stockAggregate._sum.availableQuantity ?? 0,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      overstockedCount,
      deadStockCount,
      activeAlertsCount,
    },
    fastMoving,
    slowMoving,
  };
};

export default function SmartStockDashboard() {
  const { shopDomain, lastSyncedAt, stats, fastMoving, slowMoving } =
    useLoaderData<typeof loader>();

  return (
    <s-page heading="SmartStock Dashboard">
      <s-button slot="primary-action" href="/app/inventory">
        Manage Inventory
      </s-button>

      <s-section heading="Inventory Overview">
        <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="base">
          <StatCard
            title="Total Products"
            value={stats.totalProducts}
            subtitle="Synced from Shopify"
            tone="info"
            badgeLabel="Catalog"
          />
          <StatCard
            title="Total Stock Units"
            value={stats.totalStockUnits}
            subtitle="Available across locations"
            tone="success"
            badgeLabel="Units"
          />
          <StatCard
            title="Low Stock Products"
            value={stats.lowStockCount}
            subtitle="Below minimum threshold"
            tone="warning"
            badgeLabel="Low Stock"
          />
          <StatCard
            title="Out of Stock Products"
            value={stats.outOfStockCount}
            subtitle="Zero available inventory"
            tone="critical"
            badgeLabel="Out of Stock"
          />
          <StatCard
            title="Overstocked Products"
            value={stats.overstockedCount}
            subtitle="Above maximum threshold"
            tone="info"
            badgeLabel="Overstocked"
          />
          <StatCard
            title="Dead Stock Products"
            value={stats.deadStockCount}
            subtitle="No recent sales activity"
            tone="neutral"
            badgeLabel="Dead Stock"
          />
        </s-grid>
      </s-section>

      <s-section heading="Inventory Analytics">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="block" gap="base">
            <s-heading>Overall Stock Distribution</s-heading>
            <StockDistributionBar
              inStock={stats.inStockCount}
              lowStock={stats.lowStockCount}
              outOfStock={stats.outOfStockCount}
              overstocked={stats.overstockedCount}
            />
          </s-stack>
        </s-box>

        <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>Fast-Moving Products (30d)</s-heading>
              {fastMoving.length === 0 ? (
                <s-text tone="neutral">
                  Sync orders on Demand Insights to see top sellers.
                </s-text>
              ) : (
                fastMoving.map((item) => (
                  <s-stack
                    key={item.id}
                    direction="inline"
                    justifyContent="space-between"
                  >
                    <s-text>{item.product.title}</s-text>
                    <s-badge tone="success">{item.totalUnitsSold} sold</s-badge>
                  </s-stack>
                ))
              )}
            </s-stack>
          </s-box>

          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>Slow-Moving / Dead Stock</s-heading>
              {slowMoving.length === 0 ? (
                <s-text tone="neutral">
                  No dead stock detected yet.
                </s-text>
              ) : (
                slowMoving.map((item) => (
                  <s-stack
                    key={item.id}
                    direction="inline"
                    justifyContent="space-between"
                  >
                    <s-text>{item.product.title}</s-text>
                    <s-badge tone="neutral">
                      {item.daysSinceLastSale}d inactive
                    </s-badge>
                  </s-stack>
                ))
              )}
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      <s-section heading="Store & Sync Status">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="block" gap="small">
            <s-text>
              Connected Store: <strong>{shopDomain}</strong>
            </s-text>
            <s-text tone="neutral">
              Last Sync:{" "}
              {lastSyncedAt
                ? new Date(lastSyncedAt).toLocaleString()
                : "Not synced yet — sync your Shopify catalog from the Inventory page."}
            </s-text>
            <s-text tone="neutral">
              Active Stock Alerts: <strong>{stats.activeAlertsCount}</strong>
            </s-text>
          </s-stack>
        </s-box>
      </s-section>

      <s-section slot="aside" heading="Quick Navigation">
        <s-stack direction="block" gap="small">
          <s-link href="/app/inventory">Product Inventory</s-link>
          <s-link href="/app/alerts">Stock Alerts ({stats.activeAlertsCount})</s-link>
          <s-link href="/app/demand">Customer Demand Insights</s-link>
          <s-link href="/app/recent-stock">Recently Added Stock</s-link>
          <s-link href="/app/dead-stock">Dead Stock Detection</s-link>
          <s-link href="/app/forecasting">Inventory Forecasting</s-link>
          <s-link href="/app/history">Inventory Activity History</s-link>
          <s-link href="/app/settings">Threshold & Sync Settings</s-link>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
