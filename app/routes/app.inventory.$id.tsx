import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { computeStockStatus } from "../services/inventory-sync.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const product = await prisma.product.findFirst({
    where: { id: params.id, shopId: shop.id },
    include: {
      variants: {
        include: {
          inventoryRecords: true,
          thresholds: true,
        },
      },
    },
  });

  if (!product) {
    throw new Response("Product not found", { status: 404 });
  }

  return { product, shop };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);
  const formData = await request.formData();

  const intent = String(formData.get("intent") ?? "");
  const variantId = String(formData.get("variantId") ?? "");

  if (!variantId) {
    return { error: "Missing variant ID" };
  }

  if (intent === "adjust_stock") {
    const newQuantity = Math.max(0, Number(formData.get("newQuantity") ?? 0));
    const note = String(formData.get("note") ?? "Manual adjustment").trim();

    const record = await prisma.inventoryRecord.findFirst({
      where: { shopId: shop.id, variantId },
    });

    const threshold = await prisma.inventoryThreshold.findUnique({
      where: { variantId },
    });

    const minLevel = threshold?.minStockLevel ?? shop.lowStockThreshold;
    const maxLevel = threshold?.maxStockLevel ?? shop.highStockThreshold;
    const stockStatus = computeStockStatus(newQuantity, minLevel, maxLevel);

    const prevQty = record?.availableQuantity ?? 0;

    if (record) {
      await prisma.inventoryRecord.update({
        where: { id: record.id },
        data: {
          availableQuantity: newQuantity,
          stockStatus,
          lastUpdatedAt: new Date(),
        },
      });
    } else {
      await prisma.inventoryRecord.create({
        data: {
          shopId: shop.id,
          variantId,
          locationId: "default",
          locationName: "Default Location",
          availableQuantity: newQuantity,
          stockStatus,
        },
      });
    }

    await prisma.inventoryMovement.create({
      data: {
        shopId: shop.id,
        variantId,
        activityType: "MANUAL_ADJUSTMENT",
        previousQuantity: prevQty,
        quantityChange: newQuantity - prevQty,
        newQuantity,
        note: note || "Manual stock adjustment",
      },
    });

    return { saved: "Stock quantity updated and logged in Inventory History." };
  }

  if (intent === "save_threshold") {
    const minStockLevel = Math.max(0, Number(formData.get("minStockLevel") ?? shop.lowStockThreshold));
    const maxStockLevel = Math.max(
      minStockLevel + 1,
      Number(formData.get("maxStockLevel") ?? shop.highStockThreshold),
    );
    const deadStockDays = Math.max(1, Number(formData.get("deadStockDays") ?? shop.deadStockDays));

    await prisma.inventoryThreshold.upsert({
      where: { variantId },
      update: { minStockLevel, maxStockLevel, deadStockDays },
      create: {
        shopId: shop.id,
        variantId,
        minStockLevel,
        maxStockLevel,
        deadStockDays,
      },
    });

    return { saved: "Custom variant thresholds saved." };
  }

  return { error: "Unknown action" };
};

export default function ProductInventoryDetailPage() {
  const { product, shop } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <s-page heading={product.title}>
      <s-button slot="secondary-actions" href="/app/inventory">
        Back to Inventory
      </s-button>

      {actionData?.saved && <s-banner tone="success">{actionData.saved}</s-banner>}
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}

      <s-section heading="Product Overview">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="inline" gap="base" alignItems="center">
            {product.imageUrl && (
              <s-thumbnail src={product.imageUrl} alt={product.title} size="large" />
            )}
            <s-stack direction="block" gap="small">
              <s-text>
                Vendor: <strong>{product.vendor ?? "—"}</strong>
              </s-text>
              <s-text>
                Type: <strong>{product.productType ?? "—"}</strong>
              </s-text>
              <s-text>
                Status: <s-badge tone="info">{product.status}</s-badge>
              </s-text>
            </s-stack>
          </s-stack>
        </s-box>
      </s-section>

      <s-section heading={`Variants (${product.variants.length})`}>
        <s-stack direction="block" gap="base">
          {product.variants.map((v) => {
            const available = v.inventoryRecords.reduce(
              (sum, r) => sum + r.availableQuantity,
              0,
            );
            const status = v.inventoryRecords[0]?.stockStatus ?? "IN_STOCK";
            const minLevel = v.thresholds?.minStockLevel ?? shop.lowStockThreshold;
            const maxLevel = v.thresholds?.maxStockLevel ?? shop.highStockThreshold;
            const deadDays = v.thresholds?.deadStockDays ?? shop.deadStockDays;

            return (
              <s-box key={v.id} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="block" gap="base">
                  <s-stack direction="inline" justifyContent="space-between" alignItems="center">
                    <s-heading>
                      {v.title === "Default Title" ? "Default Variant" : v.title}
                    </s-heading>
                    <s-badge tone="info">{status.replace(/_/g, " ")}</s-badge>
                  </s-stack>

                  <s-text tone="neutral">
                    SKU: {v.sku ?? "—"} | Price: ${v.price.toFixed(2)} | Available:{" "}
                    <strong>{available}</strong>
                  </s-text>

                  <s-grid gridTemplateColumns="repeat(2, 1fr)" gap="base">
                    <Form method="post">
                      <input type="hidden" name="intent" value="adjust_stock" />
                      <input type="hidden" name="variantId" value={v.id} />
                      <s-stack direction="block" gap="small">
                        <s-number-field
                          label="Adjust Available Quantity"
                          name="newQuantity"
                          value={String(available)}
                          min={0}
                        />
                        <s-text-field
                          label="Adjustment Note"
                          name="note"
                          placeholder="e.g. Physical count correction"
                        />
                        <s-button type="submit" variant="primary" disabled={isSubmitting}>
                          Update Stock
                        </s-button>
                      </s-stack>
                    </Form>

                    <Form method="post">
                      <input type="hidden" name="intent" value="save_threshold" />
                      <input type="hidden" name="variantId" value={v.id} />
                      <s-stack direction="block" gap="small">
                        <s-number-field
                          label="Min Stock Level"
                          name="minStockLevel"
                          value={String(minLevel)}
                          min={0}
                        />
                        <s-number-field
                          label="Max Stock Level"
                          name="maxStockLevel"
                          value={String(maxLevel)}
                          min={1}
                        />
                        <s-number-field
                          label="Dead Stock Days"
                          name="deadStockDays"
                          value={String(deadDays)}
                          min={1}
                        />
                        <s-button type="submit" disabled={isSubmitting}>
                          Save Variant Thresholds
                        </s-button>
                      </s-stack>
                    </Form>
                  </s-grid>
                </s-stack>
              </s-box>
            );
          })}
        </s-stack>
      </s-section>
    </s-page>
  );
}
