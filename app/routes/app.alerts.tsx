import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const url = new URL(request.url);
  const search = url.searchParams.get("q")?.trim() ?? "";
  const typeFilter = url.searchParams.get("type") ?? "ALL";
  const statusFilter = url.searchParams.get("status") ?? "ACTIVE";

  const alerts = await prisma.inventoryAlert.findMany({
    where: {
      shopId: shop.id,
      ...(statusFilter === "ACTIVE"
        ? { isResolved: false }
        : statusFilter === "RESOLVED"
          ? { isResolved: true }
          : {}),
      ...(typeFilter !== "ALL" ? { alertType: typeFilter } : {}),
      ...(search
        ? {
            OR: [
              { product: { title: { contains: search, mode: "insensitive" } } },
              { variant: { title: { contains: search, mode: "insensitive" } } },
              { variant: { sku: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      product: true,
      variant: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return { alerts, search, typeFilter, statusFilter };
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

const selectStyle: React.CSSProperties = {
  padding: "8px 12px",
  borderRadius: "8px",
  border: "1px solid #8c9196",
  backgroundColor: "#ffffff",
  fontSize: "0.9rem",
  color: "#202223",
  minWidth: "170px",
  cursor: "pointer",
};

export default function AlertsPage() {
  const { alerts, search, typeFilter, statusFilter } =
    useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(search);

  const updateParam = (key: string, value: string, defaultVal: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== defaultVal) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam("q", searchInput.trim(), "");
  };

  const handleClearSearch = () => {
    setSearchInput("");
    updateParam("q", "", "");
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearchParams(new URLSearchParams());
  };

  const hasActiveFilters =
    Boolean(search) || typeFilter !== "ALL" || statusFilter !== "ACTIVE";

  return (
    <s-page heading="Stock Alerts">
      <s-section heading="Filter & Search Alerts">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              alignItems: "flex-end",
            }}
          >
            <form
              onSubmit={handleSearchSubmit}
              style={{
                display: "flex",
                gap: "8px",
                alignItems: "flex-end",
                flex: "1 1 260px",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1 }}>
                <label
                  htmlFor="alert-search"
                  style={{ fontSize: "0.85rem", fontWeight: 600 }}
                >
                  Search by product, variant, or SKU
                </label>
                <input
                  id="alert-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search alerts..."
                  style={{
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid #8c9196",
                    fontSize: "0.9rem",
                    width: "100%",
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <s-button type="submit">Search</s-button>
              {search && (
                <s-button type="button" onClick={handleClearSearch}>
                  Clear
                </s-button>
              )}
            </form>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label
                htmlFor="alert-type-filter"
                style={{ fontSize: "0.85rem", fontWeight: 600 }}
              >
                Alert Type
              </label>
              <select
                id="alert-type-filter"
                value={typeFilter}
                onChange={(e) => updateParam("type", e.target.value, "ALL")}
                style={selectStyle}
              >
                <option value="ALL">All Alert Types</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
                <option value="HIGH_STOCK">High Stock</option>
                <option value="DEAD_STOCK">Dead Stock</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label
                htmlFor="alert-status-filter"
                style={{ fontSize: "0.85rem", fontWeight: 600 }}
              >
                Status
              </label>
              <select
                id="alert-status-filter"
                value={statusFilter}
                onChange={(e) => updateParam("status", e.target.value, "ACTIVE")}
                style={selectStyle}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </div>

            {hasActiveFilters && (
              <s-button type="button" onClick={handleResetFilters}>
                Reset Filters
              </s-button>
            )}
          </div>
        </s-box>
      </s-section>

      <s-section heading={`Alerts (${alerts.length})`}>
        {alerts.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No matching alerts found</s-heading>
              <s-text tone="neutral">
                {hasActiveFilters
                  ? "Try clearing your search or resetting the filters."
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
                <s-table-header>Status</s-table-header>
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
                      <s-badge tone={alert.isResolved ? "success" : "warning"}>
                        {alert.isResolved ? "Resolved" : "Active"}
                      </s-badge>
                    </s-table-cell>
                    <s-table-cell>
                      {new Date(alert.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC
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
