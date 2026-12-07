import prisma from "../db.server";

/**
 * Ensures a Shop record exists in the database for the authenticated Shopify store.
 * Provides shop-level data isolation for all SmartStock queries.
 */
export async function ensureShopExists(shopDomain: string) {
  return prisma.shop.upsert({
    where: { shopDomain },
    update: { isInstalled: true },
    create: {
      shopDomain,
      isInstalled: true,
    },
  });
}
