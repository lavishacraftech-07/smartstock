import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const url = new URL(request.url);
  const typeFilter = url.searchParams.get("type") ?? "ALL";
  const showResolved = url.searchParams.get("resolved") === "true";

  const alerts = await prisma.inventoryAlert.findMany({
    where: {
      shopId: shop.id,
      isResolved: showResolved,
      ...(typeFilter !== "ALL" ? { alertType: typeFilter } : {}),
    },
    include: {
      product: true,
      variant: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return { alerts, typeFilter, showResolved };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);
  const formData = await request.formData();

  const alertId = String(formData.get("alertId") ?? "");
  const intent = String(formData.get("intent") ?? "resolve");

  if (alertId) {
    await prisma.inventoryAlert.updateMany({
      where: { id: alertId, shopId: shop.id },
      data: {
        isResolved: intent === "resolve",
        resolvedAt: intent === "resolve" ? new Date() : null,
      },
    });
  }

  return { ok: true };
};

function severityTone(severity: string) {
  switch (severity) {
    case "CRITICAL":
      return "critical";
    case "WARNING":
      return "warning";
    default:
      return "info";
  }
}

export default function AlertsPage() {
  const { alerts, typeFilter, showResolved } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== "ALL" && value !== "false") {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  return (
    <s-page heading="Stock Alerts">
      <s-section heading="Filter Alerts">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack direction="inline" gap="base">
            <s-select
              label="Alert Type"
              value={typeFilter}
              onChange={(e: any) => updateParam("type", e.target.value)}
            >
              <option value="ALL">All Types</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="HIGH_STOCK">High Stock</option>
              <option value="DEAD_STOCK">Dead Stock</option>
            </s-select>

            <s-select
              label="Status"
              value={showResolved ? "true" : "false"}
              onChange={(e: any) => updateParam("resolved", e.target.value)}
            >
              <option value="false">Active Alerts</option>
              <option value="true">Resolved Alerts</option>
            </s-select>
          </s-stack>
        </s-box>
      </s-section>

      <s-section heading={`Alerts (${alerts.length})`}>
        {alerts.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No {showResolved ? "resolved" : "active"} alerts</s-heading>
              <s-text tone="neutral">
                {showResolved
                  ? "Resolved alerts will appear here."
                  : "All inventory levels are within your configured thresholds."}
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Severity</s-table-header>
                <s-table-header>Type</s-table-header>
                <s-table-header>Message</s-table-header>
                <s-table-header>Created</s-table-header>
                <s-table-header>Action</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {alerts.map((alert) => (
                  <s-table-row key={alert.id}>
                    <s-table-cell>
                      <s-badge tone={severityTone(alert.severity)}>
                        {alert.severity}
                      </s-badge>
                    </s-table-cell>
                    <s-table-cell>{alert.alertType.replace(/_/g, " ")}</s-table-cell>
                    <s-table-cell>{alert.message}</s-table-cell>
                    <s-table-cell>
                      {new Date(alert.createdAt).toLocaleString()}
                    </s-table-cell>
                    <s-table-cell>
                      <Form method="post">
                        <input type="hidden" name="alertId" value={alert.id} />
                        <input
                          type="hidden"
                          name="intent"
                          value={alert.isResolved ? "reopen" : "resolve"}
                        />
                        <s-button type="submit">
                          {alert.isResolved ? "Reopen" : "Resolve"}
                        </s-button>
                      </Form>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          </s-box>
        )}
      </s-section>
    </s-page>
  );
}
