import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/**
 * Handles Shopify's mandatory GDPR / privacy compliance webhooks:
 * - customers/data_request
 * - customers/redact
 * - shop/redact
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, shop: shopDomain } = await authenticate.webhook(request);

  if (topic === "SHOP_REDACT") {
    await prisma.shop.deleteMany({ where: { shopDomain } });
    await prisma.session.deleteMany({ where: { shop: shopDomain } });
  }

  // SmartStock does not store customer PII (names, emails, addresses),
  // so customers/data_request and customers/redact require no PII deletion.
  return new Response();
};
