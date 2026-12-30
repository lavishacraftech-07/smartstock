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
  const daysParam = Number(url.searchParams.get("days"));
  const minDays =
    [30, 60, 90, 180].includes(daysParam) ? daysParam : shop.deadStockDays;

  const { allowed, currentPlan } = await requirePlanAccess(shop.id, "PRO", admin);
  if (!allowed) {
    return {
      allowed: false as const,
      currentPlan,
      records: [],
      totalTiedUpValue: 0,
      deadStockDays: shop.deadStockDays,
      minDays,
    };
  }

  const records = await prisma.deadStockRecord.findMany({
    where: {
      shopId: shop.id,
      daysSinceLastSale: { gte: minDays },
    },
    include: {
      product: true,
      variant: true,
    },
    orderBy: { estimatedValue: "desc" },
  });

  const totalTiedUpValue = records.reduce((sum, r) => sum + r.estimatedValue, 0);

  return {
    allowed: true as const,
    currentPlan,
    records,
    totalTiedUpValue,
    deadStockDays: shop.deadStockDays,
    minDays,
  };
};

export default function DeadStockPage() {
  const { allowed, currentPlan, records, totalTiedUpValue, deadStockDays, minDays } =
    useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  if (!allowed) {
    return (
      <s-page heading="Dead Stock Detection">
        <UpgradePrompt
          featureName="Dead Stock Detection"
          requiredPlan="PRO"
          currentPlan={currentPlan}
        />
      </s-page>
    );
  }

  const updateDays = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && Number(value) !== deadStockDays) {
      next.set("days", value);
    } else {
      next.delete("days");
    }
    setSearchParams(next);
  };

  return (
    <s-page heading="Dead Stock Detection">
      <s-button slot="primary-action" href="/app/settings">
        Configure Inactivity Days ({deadStockDays}d)
      </s-button>

      <s-section heading="Filter by Inactivity Period">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxWidth: "240px" }}>
            <label htmlFor="deadstock-days" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              Minimum Days Since Last Sale
            </label>
            <select
              id="deadstock-days"
              value={String(minDays)}
              onChange={(e) => updateDays(e.target.value)}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #8c9196",
                backgroundColor: "#ffffff",
                fontSize: "0.9rem",
                cursor: "pointer",
              }}
            >
              <option value={String(deadStockDays)}>
                Default ({deadStockDays} days)
              </option>
              <option value="30">30+ days</option>
              <option value="60">60+ days</option>
              <option value="90">90+ days</option>
              <option value="180">180+ days</option>
            </select>
          </div>
        </s-box>
      </s-section>

      <s-section heading="Dead Stock Summary">
        <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base" background="subdued">
            <s-stack direction="block" gap="small">
              <s-text tone="neutral">Dead Stock Variants</s-text>
              <s-heading>{records.length}</s-heading>
              <s-text tone="neutral">No sales for {deadStockDays}+ days</s-text>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base" background="subdued">
            <s-stack direction="block" gap="small">
              <s-text tone="neutral">Estimated Tied-Up Value</s-text>
              <s-heading>${totalTiedUpValue.toFixed(2)}</s-heading>
              <s-text tone="neutral">Capital locked in slow-moving stock</s-text>
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      <s-section heading={`Inactive Products (${records.length})`}>
        {records.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No dead stock detected</s-heading>
              <s-text tone="neutral">
                Sync your products and orders to detect items with no sales for {deadStockDays}+ days.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header>SKU</s-table-header>
                <s-table-header format="numeric">Available Qty</s-table-header>
                <s-table-header format="currency">Est. Value</s-table-header>
                <s-table-header>Last Sale</s-table-header>
                <s-table-header>Inactivity Tier</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {records.map((r) => (
                  <s-table-row key={r.id}>
                    <s-table-cell>
                      {r.product.title}
                      {r.variant.title !== "Default Title"
                        ? ` (${r.variant.title})`
                        : ""}
                    </s-table-cell>
                    <s-table-cell>{r.variant.sku ?? "—"}</s-table-cell>
                    <s-table-cell>{r.availableQuantity}</s-table-cell>
                    <s-table-cell>${r.estimatedValue.toFixed(2)}</s-table-cell>
                    <s-table-cell>
                      {r.lastSaleDate
                        ? new Date(r.lastSaleDate).toISOString().slice(0, 10)
                        : "No recent sales"}
                    </s-table-cell>
                    <s-table-cell>
                      <s-badge tone="neutral">
                        {r.inactivityTier.replace(/_/g, " ")}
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
