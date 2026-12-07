import prisma from "../db.server";

export type StockStatus =
  | "IN_STOCK"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "OVERSTOCKED";

export function computeStockStatus(
  availableQuantity: number,
  lowThreshold: number,
  highThreshold: number,
): StockStatus {
  if (availableQuantity <= 0) return "OUT_OF_STOCK";
  if (availableQuantity <= lowThreshold) return "LOW_STOCK";
  if (availableQuantity >= highThreshold) return "OVERSTOCKED";
  return "IN_STOCK";
}

interface AdminGraphQLClient {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

const PRODUCTS_SYNC_QUERY = `#graphql
  query SmartStockSyncProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          title
          handle
          vendor
          productType
          status
          featuredMedia {
            preview {
              image {
                url
              }
            }
          }
          variants(first: 50) {
            edges {
              node {
                id
                title
                sku
                barcode
                price
                compareAtPrice
                inventoryItem {
                  id
                  inventoryLevels(first: 5) {
                    edges {
                      node {
                        location {
                          id
                          name
                        }
                        quantities(names: ["available", "on_hand", "committed"]) {
                          name
                          quantity
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export async function syncShopInventory(
  admin: AdminGraphQLClient,
  shopId: string,
) {
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: shopId } });

  let hasNextPage = true;
  let cursor: string | null = null;
  let syncedProducts = 0;
  let syncedVariants = 0;

  while (hasNextPage) {
    const response = await admin.graphql(PRODUCTS_SYNC_QUERY, {
      variables: { first: 50, after: cursor },
    });
    const json = (await response.json()) as any;
    if (json.errors?.length) {
      throw new Error(
        json.errors.map((e: any) => e.message).join("; "),
      );
    }
    const productsData = json.data?.products;
    if (!productsData) break;

    for (const edge of productsData.edges ?? []) {
      const p = edge.node;
      const imageUrl = p.featuredMedia?.preview?.image?.url ?? null;

      const product = await prisma.product.upsert({
        where: {
          shopId_shopifyProductId: {
            shopId,
            shopifyProductId: p.id,
          },
        },
        update: {
          title: p.title,
          handle: p.handle,
          vendor: p.vendor,
          productType: p.productType,
          status: p.status,
          imageUrl,
        },
        create: {
          shopId,
          shopifyProductId: p.id,
          title: p.title,
          handle: p.handle,
          vendor: p.vendor,
          productType: p.productType,
          status: p.status,
          imageUrl,
        },
      });
      syncedProducts++;

      for (const vEdge of p.variants?.edges ?? []) {
        const v = vEdge.node;
        const variant = await prisma.productVariant.upsert({
          where: {
            shopId_shopifyVariantId: {
              shopId,
              shopifyVariantId: v.id,
            },
          },
          update: {
            productId: product.id,
            shopifyInventoryId: v.inventoryItem?.id ?? null,
            title: v.title,
            sku: v.sku ?? null,
            barcode: v.barcode ?? null,
            price: parseFloat(v.price ?? "0"),
            compareAtPrice: v.compareAtPrice ? parseFloat(v.compareAtPrice) : null,
          },
          create: {
            shopId,
            productId: product.id,
            shopifyVariantId: v.id,
            shopifyInventoryId: v.inventoryItem?.id ?? null,
            title: v.title,
            sku: v.sku ?? null,
            barcode: v.barcode ?? null,
            price: parseFloat(v.price ?? "0"),
            compareAtPrice: v.compareAtPrice ? parseFloat(v.compareAtPrice) : null,
          },
        });
        syncedVariants++;

        const levels = v.inventoryItem?.inventoryLevels?.edges ?? [];
        let totalAvailable = 0;
        let totalOnHand = 0;
        let totalCommitted = 0;
        let primaryLocationId = "default";
        let primaryLocationName = "Default Location";

        if (levels.length > 0) {
          primaryLocationId = levels[0].node.location?.id ?? "default";
          primaryLocationName = levels[0].node.location?.name ?? "Default Location";
          for (const lvl of levels) {
            for (const q of lvl.node.quantities ?? []) {
              if (q.name === "available") totalAvailable += q.quantity ?? 0;
              if (q.name === "on_hand") totalOnHand += q.quantity ?? 0;
              if (q.name === "committed") totalCommitted += q.quantity ?? 0;
            }
          }
        }

        const stockStatus = computeStockStatus(
          totalAvailable,
          shop.lowStockThreshold,
          shop.highStockThreshold,
        );

        const existingRecord = await prisma.inventoryRecord.findUnique({
          where: {
            shopId_variantId_locationId: {
              shopId,
              variantId: variant.id,
              locationId: primaryLocationId,
            },
          },
        });

        await prisma.inventoryRecord.upsert({
          where: {
            shopId_variantId_locationId: {
              shopId,
              variantId: variant.id,
              locationId: primaryLocationId,
            },
          },
          update: {
            locationName: primaryLocationName,
            availableQuantity: totalAvailable,
            onHandQuantity: totalOnHand,
            committedQuantity: totalCommitted,
            stockStatus,
            lastUpdatedAt: new Date(),
          },
          create: {
            shopId,
            variantId: variant.id,
            locationId: primaryLocationId,
            locationName: primaryLocationName,
            availableQuantity: totalAvailable,
            onHandQuantity: totalOnHand,
            committedQuantity: totalCommitted,
            stockStatus,
            lastUpdatedAt: new Date(),
          },
        });

        const prevQty = existingRecord?.availableQuantity ?? 0;
        if (!existingRecord || prevQty !== totalAvailable) {
          await prisma.inventoryMovement.create({
            data: {
              shopId,
              variantId: variant.id,
              activityType: existingRecord ? "SYNC" : "STOCK_ADDED",
              previousQuantity: prevQty,
              quantityChange: totalAvailable - prevQty,
              newQuantity: totalAvailable,
              note: existingRecord
                ? "Synchronized from Shopify"
                : "Initial Shopify inventory sync",
            },
          });
        }

        await syncVariantAlerts(shopId, product.id, variant.id, p.title, v.title, totalAvailable, stockStatus);
      }
    }

    hasNextPage = Boolean(productsData.pageInfo?.hasNextPage);
    cursor = productsData.pageInfo?.endCursor ?? null;
  }

  await prisma.shop.update({
    where: { id: shopId },
    data: { lastSyncedAt: new Date() },
  });

  return { syncedProducts, syncedVariants };
}

async function syncVariantAlerts(
  shopId: string,
  productId: string,
  variantId: string,
  productTitle: string,
  variantTitle: string,
  availableQuantity: number,
  stockStatus: StockStatus,
) {
  // Resolve existing unresolved alerts for this variant if status is now IN_STOCK
  if (stockStatus === "IN_STOCK") {
    await prisma.inventoryAlert.updateMany({
      where: { shopId, variantId, isResolved: false },
      data: { isResolved: true, resolvedAt: new Date() },
    });
    return;
  }

  const alertType =
    stockStatus === "OUT_OF_STOCK"
      ? "OUT_OF_STOCK"
      : stockStatus === "LOW_STOCK"
        ? "LOW_STOCK"
        : "HIGH_STOCK";

  const severity =
    stockStatus === "OUT_OF_STOCK"
      ? "CRITICAL"
      : stockStatus === "LOW_STOCK"
        ? "WARNING"
        : "INFO";

  const label = variantTitle === "Default Title" ? productTitle : `${productTitle} (${variantTitle})`;
  const message =
    stockStatus === "OUT_OF_STOCK"
      ? `${label} is out of stock (0 units).`
      : stockStatus === "LOW_STOCK"
        ? `${label} is running low (${availableQuantity} units left).`
        : `${label} is overstocked (${availableQuantity} units).`;

  const existing = await prisma.inventoryAlert.findFirst({
    where: { shopId, variantId, alertType, isResolved: false },
  });

  if (!existing) {
    await prisma.inventoryAlert.create({
      data: {
        shopId,
        productId,
        variantId,
        alertType,
        severity,
        message,
      },
    });
  }
}
