import prisma from "../db.server";

interface AdminGraphQLClient {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

const ORDERS_SYNC_QUERY = `#graphql
  query SmartStockSyncOrders($first: Int!, $after: String) {
    orders(first: $first, after: $after, sortKey: PROCESSED_AT, reverse: true) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          name
          processedAt
          cancelledAt
          displayFinancialStatus
          displayFulfillmentStatus
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          lineItems(first: 50) {
            edges {
              node {
                title
                sku
                quantity
                variant {
                  id
                }
                originalUnitPriceSet {
                  shopMoney {
                    amount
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

export async function syncShopOrders(
  admin: AdminGraphQLClient,
  shopId: string,
) {
  let hasNextPage = true;
  let cursor: string | null = null;
  let syncedOrders = 0;
  let pageCount = 0;

  // Sync up to 5 pages (250 recent orders) per run
  while (hasNextPage && pageCount < 5) {
    const response = await admin.graphql(ORDERS_SYNC_QUERY, {
      variables: { first: 50, after: cursor },
    });
    const json = (await response.json()) as any;
    if (json.errors?.length) {
      throw new Error(json.errors.map((e: any) => e.message).join("; "));
    }
    const ordersData = json.data?.orders;
    if (!ordersData) break;

    for (const edge of ordersData.edges ?? []) {
      const o = edge.node;
      if (o.cancelledAt) continue;
      const totalPrice = parseFloat(o.totalPriceSet?.shopMoney?.amount ?? "0");
      const currency = o.totalPriceSet?.shopMoney?.currencyCode ?? "USD";

      const order = await prisma.order.upsert({
        where: {
          shopId_shopifyOrderId: {
            shopId,
            shopifyOrderId: o.id,
          },
        },
        update: {
          orderNumber: o.name,
          totalPrice,
          currency,
          financialStatus: o.displayFinancialStatus,
          fulfillmentStatus: o.displayFulfillmentStatus,
          processedAt: new Date(o.processedAt),
        },
        create: {
          shopId,
          shopifyOrderId: o.id,
          orderNumber: o.name,
          totalPrice,
          currency,
          financialStatus: o.displayFinancialStatus,
          fulfillmentStatus: o.displayFulfillmentStatus,
          processedAt: new Date(o.processedAt),
        },
      });

      // Replace line items for this order to keep them in sync
      await prisma.orderItem.deleteMany({ where: { orderId: order.id } });

      for (const liEdge of o.lineItems?.edges ?? []) {
        const li = liEdge.node;
        let variantId: string | null = null;
        if (li.variant?.id) {
          const v = await prisma.productVariant.findUnique({
            where: {
              shopId_shopifyVariantId: {
                shopId,
                shopifyVariantId: li.variant.id,
              },
            },
            select: { id: true },
          });
          variantId = v?.id ?? null;
        }

        await prisma.orderItem.create({
          data: {
            orderId: order.id,
            variantId,
            sku: li.sku ?? null,
            title: li.title,
            quantity: li.quantity ?? 1,
            price: parseFloat(li.originalUnitPriceSet?.shopMoney?.amount ?? "0"),
          },
        });
      }

      syncedOrders++;
    }

    hasNextPage = Boolean(ordersData.pageInfo?.hasNextPage);
    cursor = ordersData.pageInfo?.endCursor ?? null;
    pageCount++;
  }

  await recalculateAnalytics(shopId);
  return { syncedOrders };
}

export async function recalculateAnalytics(shopId: string) {
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: shopId } });
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const fifteenDaysAgo = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);

  const variants = await prisma.productVariant.findMany({
    where: { shopId },
    include: {
      product: true,
      inventoryRecords: true,
      orderItems: {
        include: { order: true },
      },
    },
  });

  // Clear previous calculated records for this shop
  await prisma.demandInsight.deleteMany({ where: { shopId } });
  await prisma.deadStockRecord.deleteMany({ where: { shopId } });
  await prisma.forecastRecord.deleteMany({ where: { shopId } });

  for (const variant of variants) {
    const currentStock = variant.inventoryRecords.reduce(
      (sum, rec) => sum + rec.availableQuantity,
      0,
    );

    let unitsLast30 = 0;
    let unitsRecent15 = 0;
    let unitsPrev15 = 0;
    const orderIds30 = new Set<string>();
    let lastSaleDate: Date | null = null;

    for (const item of variant.orderItems) {
      const processedAt = item.order.processedAt;
      if (!lastSaleDate || processedAt > lastSaleDate) {
        lastSaleDate = processedAt;
      }
      if (processedAt >= thirtyDaysAgo) {
        unitsLast30 += item.quantity;
        orderIds30.add(item.orderId);
        if (processedAt >= fifteenDaysAgo) {
          unitsRecent15 += item.quantity;
        } else {
          unitsPrev15 += item.quantity;
        }
      }
    }

    const salesFrequency = Number((unitsLast30 / 30).toFixed(2));
    let demandTrend = "STABLE";
    if (unitsRecent15 > unitsPrev15 * 1.2 && unitsRecent15 > 0) {
      demandTrend = "INCREASING";
    } else if (unitsPrev15 > unitsRecent15 * 1.2 && unitsPrev15 > 0) {
      demandTrend = "DECREASING";
    }

    // 1. Demand Insight
    if (unitsLast30 > 0) {
      await prisma.demandInsight.create({
        data: {
          shopId,
          productId: variant.productId,
          variantId: variant.id,
          totalUnitsSold: unitsLast30,
          orderCount: orderIds30.size,
          salesFrequency,
          demandTrend,
          periodDays: 30,
        },
      });
    }

    // 2. Dead Stock Detection
    const daysSinceLastSale = lastSaleDate
      ? Math.floor(
          (now.getTime() - lastSaleDate.getTime()) / (24 * 60 * 60 * 1000),
        )
      : shop.deadStockDays;

    if (currentStock > 0 && daysSinceLastSale >= shop.deadStockDays) {
      const inactivityTier =
        daysSinceLastSale >= 90
          ? "90_PLUS_DAYS"
          : daysSinceLastSale >= 60
            ? "60_DAYS"
            : "30_DAYS";

      await prisma.deadStockRecord.create({
        data: {
          shopId,
          productId: variant.productId,
          variantId: variant.id,
          availableQuantity: currentStock,
          estimatedValue: Number((currentStock * variant.price).toFixed(2)),
          daysSinceLastSale,
          lastSaleDate,
          inactivityTier,
        },
      });
    }

    // 3. Rule-based Inventory Forecasting
    const estimatedDaysLeft =
      salesFrequency > 0 ? Math.floor(currentStock / salesFrequency) : null;
    const target30DayStock = Math.ceil(salesFrequency * 30);
    const recommendedRestockQty = Math.max(0, target30DayStock - currentStock);

    await prisma.forecastRecord.create({
      data: {
        shopId,
        productId: variant.productId,
        variantId: variant.id,
        averageDailySales: salesFrequency,
        currentStock,
        estimatedDaysLeft,
        recommendedRestockQty,
        demandTrend,
        isPrediction: true,
      },
    });
  }
}
