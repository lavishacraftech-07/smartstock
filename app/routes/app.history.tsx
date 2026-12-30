import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { requirePlanAccess } from "../services/plan.server";
import { UpgradePrompt } from "../components/UpgradePrompt";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const url = new URL(request.url);
  const activityFilter = url.searchParams.get("activity") ?? "ALL";
  const locationFilter = url.searchParams.get("location") ?? "ALL";

  const { allowed, currentPlan } = await requirePlanAccess(shop.id, "PRO", admin);
  if (!allowed) {
    return {
      allowed: false as const,
      currentPlan,
      movements: [],
      locations: [],
      activityFilter,
      locationFilter,
    };
  }

  const [movements, locations] = await Promise.all([
    prisma.inventoryMovement.findMany({
      where: {
        shopId: shop.id,
        ...(activityFilter !== "ALL" ? { activityType: activityFilter } : {}),
        ...(locationFilter !== "ALL" ? { locationId: locationFilter } : {}),
      },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.location.findMany({
      where: { shopId: shop.id, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return { allowed: true as const, currentPlan, movements, locations, activityFilter, locationFilter };
};

function activityTone(activityType: string) {
  switch (activityType) {
    case "STOCK_ADDED":
      return "success";
    case "STOCK_REDUCED":
    case "SALE":
      return "warning";
    case "SYNC":
      return "info";
    default:
      return "neutral";
  }
}

export default function HistoryPage() {
  const { allowed, currentPlan, movements, locations, activityFilter, locationFilter } =
    useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  if (!allowed) {
    return (
      <s-page heading="Inventory History">
        <UpgradePrompt
          featureName="Inventory History"
          requiredPlan="PRO"
          currentPlan={currentPlan}
        />
      </s-page>
    );
  }

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== "ALL") {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  return (
    <s-page heading="Inventory History">
      <s-section heading="Filter Activity">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="history-activity" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Activity Type
              </label>
              <select
                id="history-activity"
                value={activityFilter}
                onChange={(e) => updateFilter("activity", e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #8c9196",
                  backgroundColor: "#ffffff",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                <option value="ALL">All Activities</option>
                <option value="STOCK_ADDED">Stock Added</option>
                <option value="STOCK_REDUCED">Stock Reduced</option>
                <option value="SALE">Sale</option>
                <option value="MANUAL_ADJUSTMENT">Manual Adjustment</option>
                <option value="STATUS_CHANGE">Status Change</option>
                <option value="SYNC">Shopify Sync</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="history-location" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Location
              </label>
              <select
                id="history-location"
                value={locationFilter}
                onChange={(e) => updateFilter("location", e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #8c9196",
                  backgroundColor: "#ffffff",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                <option value="ALL">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.shopifyLocationId}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </s-box>
      </s-section>

      <s-section heading={`Activity Log (${movements.length})`}>
        {movements.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No inventory movements recorded</s-heading>
              <s-text tone="neutral">
                Stock additions, reductions, sales, and Shopify sync events will appear here.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header>Activity</s-table-header>
                <s-table-header format="numeric">Change</s-table-header>
                <s-table-header format="numeric">New Qty</s-table-header>
                <s-table-header>Note</s-table-header>
                <s-table-header>Timestamp</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {movements.map((m) => (
                  <s-table-row key={m.id}>
                    <s-table-cell>
                      {m.variant.product.title}
                      {m.variant.title !== "Default Title"
                        ? ` (${m.variant.title})`
                        : ""}
                    </s-table-cell>
                    <s-table-cell>
                      <s-badge tone={activityTone(m.activityType)}>
                        {m.activityType.replace(/_/g, " ")}
                      </s-badge>
                    </s-table-cell>
                    <s-table-cell>
                      {m.quantityChange > 0
                        ? `+${m.quantityChange}`
                        : m.quantityChange}
                    </s-table-cell>
                    <s-table-cell>{m.newQuantity}</s-table-cell>
                    <s-table-cell>{m.note ?? "—"}</s-table-cell>
                    <s-table-cell>
                      {new Date(m.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC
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
