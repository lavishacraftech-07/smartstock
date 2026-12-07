import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { computeStockStatus } from "../services/inventory-sync.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop: shopDomain, payload } = await authenticate.webhook(request);

  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop) return new Response();

  const inventoryItemId = payload?.inventory_item_id
    ? `gid://shopify/InventoryItem/${payload.inventory_item_id}`
    : null;
  const available = typeof payload?.available === "number" ? payload.available : null;

  if (!inventoryItemId || available === null) {
    return new Response();
  }

  const variant = await prisma.productVariant.findFirst({
    where: { shopId: shop.id, shopifyInventoryId: inventoryItemId },
    include: { thresholds: true },
  });

  if (!variant) return new Response();

  const minLevel = variant.thresholds?.minStockLevel ?? shop.lowStockThreshold;
  const maxLevel = variant.thresholds?.maxStockLevel ?? shop.highStockThreshold;
  const stockStatus = computeStockStatus(available, minLevel, maxLevel);

  const existing = await prisma.inventoryRecord.findFirst({
    where: { shopId: shop.id, variantId: variant.id },
  });

  const prevQty = existing?.availableQuantity ?? 0;

  if (existing) {
    await prisma.inventoryRecord.update({
      where: { id: existing.id },
      data: {
        availableQuantity: available,
        stockStatus,
        lastUpdatedAt: new Date(),
      },
    });
  }

  if (prevQty !== available) {
    await prisma.inventoryMovement.create({
      data: {
        shopId: shop.id,
        variantId: variant.id,
        activityType: "SYNC",
        previousQuantity: prevQty,
        quantityChange: available - prevQty,
        newQuantity: available,
        note: "Real-time Shopify inventory_levels/update webhook",
      },
    });
  }

  return new Response();
};
