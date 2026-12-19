import prisma from "../db.server";

export type StockStatus =
  | "IN_STOCK"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "OVERSTOCKED"
  | "NOT_TRACKED";

export function computeStockStatus(
  availableQuantity: number,
  lowThreshold: number,
  highThreshold: number,
  tracked = true,
): StockStatus {
  if (!tracked) return "NOT_TRACKED";
  if (availableQuantity <= 0) return "OUT_OF_STOCK";
  if (availableQuantity <= lowThreshold) return "LOW_STOCK";
  if (availableQuantity >= highThreshold) return "OVERSTOCKED";
  return "IN_STOCK";
}

interface AdminGraphQLClient {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

const LOCATIONS_SYNC_QUERY = `#graphql
  query SmartStockSyncLocations($first: Int!, $after: String) {
    locations(first: $first, after: $after, includeInactive: true) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          name
          isActive
          address {
            address1
            city
            province
            country
            zip
          }
        }
      }
    }
  }
`;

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
          isGiftCard
          featuredMedia {
            preview {
              image {
                url
              }
            }
          }
          variants(first: 100) {
            pageInfo {
              hasNextPage
              endCursor
            }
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
                  tracked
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

const PRODUCT_VARIANTS_QUERY = `#graphql
  query SmartStockSyncProductVariants($productId: ID!, $after: String) {
    product(id: $productId) {
      variants(first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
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
              tracked
              inventoryLevels(first: 10) {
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
`;

async function graphqlWithRetry(
  admin: AdminGraphQLClient,
  query: string,
  variables: Record<string, unknown>,
  maxRetries = 3,
): Promise<any> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await admin.graphql(query, { variables });
    if (response.status === 429 && attempt < maxRetries) {
      const retryAfter = Number(response.headers.get("Retry-After") ?? "2");
      await new Promise((r) => setTimeout(r, Math.max(1, retryAfter) * 1000));
      continue;
    }
    const json = (await response.json()) as any;
    const isThrottled = json.errors?.some(
      (e: any) => e.extensions?.code === "THROTTLED",
    );
    if (isThrottled && attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    if (json.errors?.length) {
      throw new Error(json.errors.map((e: any) => e.message).join("; "));
    }
    return json;
  }
  throw new Error("Shopify GraphQL request failed after rate-limit retries");
}

export async function syncShopLocations(
  admin: AdminGraphQLClient,
  shopId: string,
) {
  let hasNextPage = true;
  let cursor: string | null = null;
  let syncedLocations = 0;

  while (hasNextPage) {
    const json = await graphqlWithRetry(admin, LOCATIONS_SYNC_QUERY, {
      first: 50,
      after: cursor,
    });
    const locData = json.data?.locations;
    if (!locData) {
      throw new Error("Shopify GraphQL returned no locations data during sync");
    }

    for (const edge of locData.edges ?? []) {
      const loc = edge.node;
      await prisma.location.upsert({
        where: {
          shopId_shopifyLocationId: {
            shopId,
            shopifyLocationId: loc.id,
          },
        },
        update: {
          name: loc.name,
          isActive: Boolean(loc.isActive),
          address1: loc.address?.address1 ?? null,
          city: loc.address?.city ?? null,
          province: loc.address?.province ?? null,
          country: loc.address?.country ?? null,
          zip: loc.address?.zip ?? null,
        },
        create: {
          shopId,
          shopifyLocationId: loc.id,
          name: loc.name,
          isActive: Boolean(loc.isActive),
          address1: loc.address?.address1 ?? null,
          city: loc.address?.city ?? null,
          province: loc.address?.province ?? null,
          country: loc.address?.country ?? null,
          zip: loc.address?.zip ?? null,
        },
      });
      syncedLocations++;
    }

    hasNextPage = Boolean(locData.pageInfo?.hasNextPage);
    cursor = locData.pageInfo?.endCursor ?? null;
  }

  return { syncedLocations };
}

export async function syncShopInventory(
  admin: AdminGraphQLClient,
  shopId: string,
) {
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: shopId } });
  await syncShopLocations(admin, shopId);

  let hasNextPage = true;
  let cursor: string | null = null;
  let syncedProducts = 0;
  let syncedVariants = 0;

  while (hasNextPage) {
    const json = await graphqlWithRetry(admin, PRODUCTS_SYNC_QUERY, {
      first: 50,
      after: cursor,
    });
    const productsData = json.data?.products;
    if (!productsData) {
      throw new Error("Shopify GraphQL returned no products data during sync");
    }

    for (const edge of productsData.edges ?? []) {
      const p = edge.node;
      if (p.isGiftCard) continue;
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

      const variantEdges: any[] = [...(p.variants?.edges ?? [])];
      let variantHasNextPage = Boolean(p.variants?.pageInfo?.hasNextPage);
      let variantCursor: string | null = p.variants?.pageInfo?.endCursor ?? null;

      while (variantHasNextPage && variantCursor) {
        const vJson = await graphqlWithRetry(admin, PRODUCT_VARIANTS_QUERY, {
          productId: p.id,
          after: variantCursor,
        });
        const vConn = vJson.data?.product?.variants;
        if (!vConn) break;
        variantEdges.push(...(vConn.edges ?? []));
        variantHasNextPage = Boolean(vConn.pageInfo?.hasNextPage);
        variantCursor = vConn.pageInfo?.endCursor ?? null;
      }

      for (const vEdge of variantEdges) {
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
            tracked: v.inventoryItem?.tracked ?? true,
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
            tracked: v.inventoryItem?.tracked ?? true,
            title: v.title,
            sku: v.sku ?? null,
            barcode: v.barcode ?? null,
            price: parseFloat(v.price ?? "0"),
            compareAtPrice: v.compareAtPrice ? parseFloat(v.compareAtPrice) : null,
          },
          include: { thresholds: true },
        });
        syncedVariants++;

        const levels = v.inventoryItem?.inventoryLevels?.edges ?? [];
        const isTracked = v.inventoryItem?.tracked ?? true;
        const minLevel = variant.thresholds?.minStockLevel ?? shop.lowStockThreshold;
        const maxLevel = variant.thresholds?.maxStockLevel ?? shop.highStockThreshold;

        const locationEntries =
          levels.length > 0
            ? levels.map((lvl: any) => {
                let available = 0;
                let onHand = 0;
                let committed = 0;
                for (const q of lvl.node.quantities ?? []) {
                  if (q.name === "available") available = q.quantity ?? 0;
                  if (q.name === "on_hand") onHand = q.quantity ?? 0;
                  if (q.name === "committed") committed = q.quantity ?? 0;
                }
                return {
                  locationId: lvl.node.location?.id ?? "default",
                  locationName: lvl.node.location?.name ?? "Default Location",
                  available,
                  onHand,
                  committed,
                };
              })
            : [
                {
                  locationId: "default",
                  locationName: "Default Location",
                  available: 0,
                  onHand: 0,
                  committed: 0,
                },
              ];

        let totalAvailable = 0;
        let worstStatus: StockStatus = isTracked ? "IN_STOCK" : "NOT_TRACKED";

        for (const loc of locationEntries) {
          totalAvailable += loc.available;
          const locStatus = computeStockStatus(
            loc.available,
            minLevel,
            maxLevel,
            isTracked,
          );
          if (locStatus === "OUT_OF_STOCK") worstStatus = "OUT_OF_STOCK";
          else if (locStatus === "LOW_STOCK" && worstStatus !== "OUT_OF_STOCK") {
            worstStatus = "LOW_STOCK";
          }

          const existingRecord = await prisma.inventoryRecord.findUnique({
            where: {
              shopId_variantId_locationId: {
                shopId,
                variantId: variant.id,
                locationId: loc.locationId,
              },
            },
          });

          await prisma.inventoryRecord.upsert({
            where: {
              shopId_variantId_locationId: {
                shopId,
                variantId: variant.id,
                locationId: loc.locationId,
              },
            },
            update: {
              locationName: loc.locationName,
              availableQuantity: loc.available,
              onHandQuantity: loc.onHand,
              committedQuantity: loc.committed,
              stockStatus: locStatus,
              lastUpdatedAt: new Date(),
            },
            create: {
              shopId,
              variantId: variant.id,
              locationId: loc.locationId,
              locationName: loc.locationName,
              availableQuantity: loc.available,
              onHandQuantity: loc.onHand,
              committedQuantity: loc.committed,
              stockStatus: locStatus,
              lastUpdatedAt: new Date(),
            },
          });

          const prevQty = existingRecord?.availableQuantity ?? 0;
          if (!existingRecord || prevQty !== loc.available) {
            await prisma.inventoryMovement.create({
              data: {
                shopId,
                variantId: variant.id,
                locationId: loc.locationId,
                locationName: loc.locationName,
                activityType: "SYNC",
                previousQuantity: prevQty,
                quantityChange: loc.available - prevQty,
                newQuantity: loc.available,
                note: `Shopify catalog sync (${loc.locationName})`,
              },
            });
          }
        }

        const stockStatus = worstStatus;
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

export async function syncVariantAlerts(
  shopId: string,
  productId: string,
  variantId: string,
  productTitle: string,
  variantTitle: string,
  availableQuantity: number,
  stockStatus: StockStatus,
) {
  // Resolve existing unresolved alerts for this variant if status is now IN_STOCK or NOT_TRACKED
  if (stockStatus === "IN_STOCK" || stockStatus === "NOT_TRACKED") {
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
