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

  const { allowed, currentPlan } = await requirePlanAccess(shop.id, "PRO", admin);
  if (!allowed) {
    return { allowed: false as const, currentPlan, movements: [] };
  }

  const movements = await prisma.inventoryMovement.findMany({
    where: {
      shopId: shop.id,
      quantityChange: { gt: 0 },
    },
    include: {
      variant: {
        include: {
          product: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return { allowed: true as const, currentPlan, movements };
};

export default function RecentStockPage() {
  const { allowed, currentPlan, movements } = useLoaderData<typeof loader>();

  if (!allowed) {
    return (
      <s-page heading="Recently Added Stock">
        <UpgradePrompt
          featureName="Recently Added Stock"
          requiredPlan="PRO"
          currentPlan={currentPlan}
        />
      </s-page>
    );
  }

  return (
    <s-page heading="Recently Added Stock">
      <s-section heading={`Recent Stock Additions (${movements.length})`}>
        {movements.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No recent stock additions</s-heading>
              <s-text tone="neutral">
                When new inventory is synced or added, the previous, added, and current quantities will appear here.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header>SKU</s-table-header>
                <s-table-header format="numeric">Previous Qty</s-table-header>
                <s-table-header format="numeric">Added Qty</s-table-header>
                <s-table-header format="numeric">Current Qty</s-table-header>
                <s-table-header>Date & Time</s-table-header>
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
                    <s-table-cell>{m.variant.sku ?? "—"}</s-table-cell>
                    <s-table-cell>{m.previousQuantity}</s-table-cell>
                    <s-table-cell>
                      <s-badge tone="success">+{m.quantityChange}</s-badge>
                    </s-table-cell>
                    <s-table-cell>{m.newQuantity}</s-table-cell>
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
