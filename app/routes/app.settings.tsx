import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { computeStockStatus } from "../services/inventory-sync.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  return {
    shop: {
      shopDomain: shop.shopDomain,
      lowStockThreshold: shop.lowStockThreshold,
      highStockThreshold: shop.highStockThreshold,
      deadStockDays: shop.deadStockDays,
      autoSyncEnabled: shop.autoSyncEnabled,
      emailAlertsEnabled: shop.emailAlertsEnabled,
      lastSyncedAt: shop.lastSyncedAt,
    },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);
  const formData = await request.formData();

  const lowStockThreshold = Math.max(0, Number(formData.get("lowStockThreshold") ?? 10));
  const highStockThreshold = Math.max(
    lowStockThreshold + 1,
    Number(formData.get("highStockThreshold") ?? 100),
  );
  const deadStockDays = Math.max(1, Number(formData.get("deadStockDays") ?? 60));
  const autoSyncEnabled = formData.get("autoSyncEnabled") === "on";
  const emailAlertsEnabled = formData.get("emailAlertsEnabled") === "on";

  await prisma.shop.update({
    where: { id: shop.id },
    data: {
      lowStockThreshold,
      highStockThreshold,
      deadStockDays,
      autoSyncEnabled,
      emailAlertsEnabled,
    },
  });

  const records = await prisma.inventoryRecord.findMany({
    where: { shopId: shop.id },
    include: {
      variant: {
        select: {
          tracked: true,
          thresholds: true,
        },
      },
    },
  });

  for (const rec of records) {
    const minLevel = rec.variant.thresholds?.minStockLevel ?? lowStockThreshold;
    const maxLevel = rec.variant.thresholds?.maxStockLevel ?? highStockThreshold;
    const nextStatus = computeStockStatus(
      rec.availableQuantity,
      minLevel,
      maxLevel,
      rec.variant.tracked,
    );
    if (nextStatus !== rec.stockStatus) {
      await prisma.inventoryRecord.update({
        where: { id: rec.id },
        data: { stockStatus: nextStatus, lastUpdatedAt: new Date() },
      });
    }
  }

  return { saved: true };
};

export default function SettingsPage() {
  const { shop } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSaving = navigation.state === "submitting";

  return (
    <s-page heading="Settings">
      {actionData?.saved && (
        <s-banner tone="success">
          Settings saved successfully. New thresholds will apply on your next inventory sync.
        </s-banner>
      )}

      <s-section heading="Inventory Thresholds & Dead Stock">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <Form method="post">
            <s-stack direction="block" gap="base">
              <s-number-field
                label="Low Stock Threshold (units)"
                name="lowStockThreshold"
                value={String(shop.lowStockThreshold)}
                min={0}
                details="Products at or below this quantity are marked Low Stock."
              />
              <s-number-field
                label="High Stock Threshold (units)"
                name="highStockThreshold"
                value={String(shop.highStockThreshold)}
                min={1}
                details="Products at or above this quantity are marked Overstocked."
              />
              <s-number-field
                label="Dead Stock Inactivity Period (days)"
                name="deadStockDays"
                value={String(shop.deadStockDays)}
                min={1}
                details="Products with no sales for this many days are flagged as Dead Stock."
              />
              <s-checkbox
                label="Enable automatic inventory synchronization"
                name="autoSyncEnabled"
                checked={shop.autoSyncEnabled}
              />
              <s-checkbox
                label="Enable email notifications for stock alerts"
                name="emailAlertsEnabled"
                checked={shop.emailAlertsEnabled}
              />
              <s-button type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save Settings"}
              </s-button>
            </s-stack>
          </Form>
        </s-box>
      </s-section>

      <s-section slot="aside" heading="Store Information">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="block" gap="small">
            <s-text>
              Store Domain: <strong>{shop.shopDomain}</strong>
            </s-text>
            <s-text tone="neutral">
              Last Synced:{" "}
              {shop.lastSyncedAt
                ? `${new Date(shop.lastSyncedAt).toISOString().slice(0, 16).replace("T", " ")} UTC`
                : "Never"}
            </s-text>
          </s-stack>
        </s-box>
      </s-section>
    </s-page>
  );
}
