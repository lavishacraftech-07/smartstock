import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { ensureShopExists } from "../services/shop.server";
import { syncShopInventory } from "../services/inventory-sync.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const url = new URL(request.url);
  const search = url.searchParams.get("q")?.trim() ?? "";
  const statusFilter = url.searchParams.get("status") ?? "ALL";
  const locationFilter = url.searchParams.get("location") ?? "ALL";
  const sortOrder = url.searchParams.get("sort") === "desc" ? "desc" : "asc";

  const [records, locations] = await Promise.all([
    prisma.inventoryRecord.findMany({
      where: {
        shopId: shop.id,
        ...(statusFilter !== "ALL" ? { stockStatus: statusFilter } : {}),
        ...(locationFilter !== "ALL" ? { locationId: locationFilter } : {}),
        ...(search
          ? {
              variant: {
                OR: [
                  { sku: { contains: search, mode: "insensitive" } },
                  { title: { contains: search, mode: "insensitive" } },
                  { product: { title: { contains: search, mode: "insensitive" } } },
                ],
              },
            }
          : {}),
      },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { availableQuantity: sortOrder },
    }),
    prisma.location.findMany({
      where: { shopId: shop.id, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    records,
    locations,
    search,
    statusFilter,
    locationFilter,
    sortOrder,
    lastSyncedAt: shop.lastSyncedAt,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  try {
    const result = await syncShopInventory(admin, shop.id);
    return { synced: true, error: null, ...result };
  } catch (err: any) {
    console.error("SmartStock sync error:", err);
    return {
      synced: false,
      error: err?.message ?? "Failed to sync inventory from Shopify.",
      syncedProducts: 0,
      syncedVariants: 0,
    };
  }
};

function statusBadgeTone(status: string) {
  switch (status) {
    case "IN_STOCK":
      return "success";
    case "LOW_STOCK":
      return "warning";
    case "OUT_OF_STOCK":
      return "critical";
    case "OVERSTOCKED":
      return "info";
    default:
      return "neutral";
  }
}

function formatStatusLabel(status: string) {
  return status.replace(/_/g, " ");
}

export default function InventoryPage() {
  const { records, locations, search, statusFilter, locationFilter, sortOrder } =
    useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(search);
  const isSyncing = navigation.state === "submitting";

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== "ALL") {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  return (
    <s-page heading="Product Inventory">
      <Form method="post" slot="primary-action">
        <s-button type="submit" variant="primary" disabled={isSyncing}>
          {isSyncing ? "Syncing..." : "Sync from Shopify"}
        </s-button>
      </Form>

      {actionData?.error && (
        <s-banner tone="critical">
          Sync failed: {actionData.error}
        </s-banner>
      )}

      {actionData?.synced && (
        <s-banner tone="success">
          Synced {actionData.syncedProducts} products and {actionData.syncedVariants} variants from Shopify.
        </s-banner>
      )}

      <s-section heading="Filter & Search">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end" }}>
            <Form
              method="get"
              style={{ display: "flex", gap: "8px", alignItems: "flex-end", flex: "1 1 260px" }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1 }}>
                <label htmlFor="inv-search" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                  Search by product, variant, or SKU
                </label>
                <input
                  id="inv-search"
                  type="text"
                  name="q"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search..."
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
            </Form>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="inv-status" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Stock Status
              </label>
              <select
                id="inv-status"
                value={statusFilter}
                onChange={(e) => updateFilter("status", e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #8c9196",
                  backgroundColor: "#ffffff",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="IN_STOCK">In Stock</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
                <option value="OVERSTOCKED">Overstocked</option>
                <option value="NOT_TRACKED">Not Tracked</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="inv-location" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Location
              </label>
              <select
                id="inv-location"
                value={locationFilter}
                onChange={(e) => updateFilter("location", e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #8c9196",
                  backgroundColor: "#ffffff",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                <option value="ALL">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.shopifyLocationId}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label htmlFor="inv-sort" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                Sort by Quantity
              </label>
              <select
                id="inv-sort"
                value={sortOrder}
                onChange={(e) => updateFilter("sort", e.target.value)}
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #8c9196",
                  backgroundColor: "#ffffff",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                <option value="asc">Lowest to Highest</option>
                <option value="desc">Highest to Lowest</option>
              </select>
            </div>
          </div>
        </s-box>
      </s-section>

      <s-section heading={`Inventory Items (${records.length})`}>
        {records.length === 0 ? (
          <s-box padding="large" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>No inventory records found</s-heading>
              <s-text tone="neutral">
                Click "Sync from Shopify" above to import your products and live inventory levels.
              </s-text>
            </s-stack>
          </s-box>
        ) : (
          <s-box borderWidth="base" borderRadius="base">
            <s-table>
              <s-table-header-row>
                <s-table-header>Product</s-table-header>
                <s-table-header>Variant</s-table-header>
                <s-table-header>SKU</s-table-header>
                <s-table-header format="currency">Price</s-table-header>
                <s-table-header format="numeric">Available</s-table-header>
                <s-table-header>Status</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {records.map((rec) => (
                  <s-table-row key={rec.id}>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small" alignItems="center">
                        {rec.variant.product.imageUrl && (
                          <s-thumbnail
                            src={rec.variant.product.imageUrl}
                            alt={rec.variant.product.title}
                            size="small"
                          />
                        )}
                        <s-link href={`/app/inventory/${rec.variant.product.id}`}>
                          {rec.variant.product.title}
                        </s-link>
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      {rec.variant.title === "Default Title"
                        ? "Default"
                        : rec.variant.title}
                    </s-table-cell>
                    <s-table-cell>{rec.variant.sku ?? "—"}</s-table-cell>
                    <s-table-cell>${rec.variant.price.toFixed(2)}</s-table-cell>
                    <s-table-cell>{rec.availableQuantity}</s-table-cell>
                    <s-table-cell>
                      <s-badge tone={statusBadgeTone(rec.stockStatus)}>
                        {formatStatusLabel(rec.stockStatus)}
                      </s-badge>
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
