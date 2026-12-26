import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { it } from "node:test";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop: shopDomain, payload } = await authenticate.webhook(request);

  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop) return new Response();

  const lineItems = Array.isArray(payload?.line_items) ? payload.line_items : [];

  for (const item of lineItems) {
    if (!item.variant_id) continue;
    const shopifyVariantId = `gid://shopify/ProductVariant/${item.variant_id}`;
    const variant = await prisma.productVariant.findUnique({
      where: {
        shopId_shopifyVariantId: {
          shopId: shop.id,
          shopifyVariantId,
        },
      },
      include: { inventoryRecords: true },
    });

    if (!variant) continue;

    const qty = Number(item.quantity ?? 0);
    const currentQty = variant.inventoryRecords[0]?.availableQuantity ?? 0;

    if (qty > 0) {
      await prisma.inventoryMovement.create({
        data: {
          shopId: shop.id,
          variantId: variant.id,
          activityType: "SALE",
          previousQuantity: currentQty,
          quantityChange: -qty,
          newQuantity: Math.max(0, currentQty - qty),
          note: `Order ${payload?.name ?? ""}`.trim(),
        },
      });
    }
  }

  return new Response();
};
