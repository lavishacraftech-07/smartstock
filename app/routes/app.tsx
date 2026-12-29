import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import "@shopify/app-bridge-react";

import { authenticate } from "../shopify.server";
import { ensureShopExists } from "../services/shop.server";
import { syncActiveSubscriptionFromShopify } from "../services/billing.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);
  await syncActiveSubscriptionFromShopify(admin, shop.id);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Dashboard</s-link>
        <s-link href="/app/inventory">Inventory</s-link>
        <s-link href="/app/alerts">Stock Alerts</s-link>
        <s-link href="/app/demand">Demand Insights</s-link>
        <s-link href="/app/recent-stock">Recently Added Stock</s-link>
        <s-link href="/app/dead-stock">Dead Stock</s-link>
        <s-link href="/app/forecasting">Forecasting</s-link>
        <s-link href="/app/history">Inventory History</s-link>
        <s-link href="/app/pricing">Pricing</s-link>
        <s-link href="/app/settings">Settings</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
