import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { computeStockStatus, syncVariantAlerts } from "../services/inventory-sync.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop: shopDomain, payload } = await authenticate.webhook(request);

  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop) return new Response();

  const inventoryItemId = payload?.inventory_item_id
    ? `gid://shopify/InventoryItem/${payload.inventory_item_id}`
    : null;
  const locationId = payload?.location_id
    ? `gid://shopify/Location/${payload.location_id}`
    : null;
  const available = typeof payload?.available === "number" ? payload.available : null;

  if (!inventoryItemId || !locationId || available === null) {
    return new Response();
  }

  const variant = await prisma.productVariant.findFirst({
    where: { shopId: shop.id, shopifyInventoryId: inventoryItemId },
    include: { thresholds: true, product: { select: { title: true } } },
  });

  if (!variant) return new Response();

  const minLevel = variant.thresholds?.minStockLevel ?? shop.lowStockThreshold;
  const maxLevel = variant.thresholds?.maxStockLevel ?? shop.highStockThreshold;
  const stockStatus = computeStockStatus(available, minLevel, maxLevel, variant.tracked);

  const existing = await prisma.inventoryRecord.findUnique({
    where: {
      shopId_variantId_locationId: {
        shopId: shop.id,
        variantId: variant.id,
        locationId,
      },
    },
  });

  // Idempotent guard against duplicate webhook deliveries
  if (
    existing &&
    existing.availableQuantity === available &&
    existing.stockStatus === stockStatus
  ) {
    return new Response();
  }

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

  await syncVariantAlerts(
    shop.id,
    variant.productId,
    variant.id,
    variant.product.title,
    variant.title,
    available,
    stockStatus,
  );

  if (prevQty !== available) {
    await prisma.inventoryMovement.create({
      data: {
        shopId: shop.id,
        variantId: variant.id,
        locationId,
        locationName: existing?.locationName ?? null,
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
