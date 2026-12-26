import { useEffect, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ensureShopExists } from "../services/shop.server";
import {
  cancelShopifySubscription,
  createShopifySubscription,
  syncActiveSubscriptionFromShopify,
} from "../services/billing.server";
import {
  PLAN_COMPARISON_ROWS,
  PRICING_PLANS,
  type BillingInterval,
  type PlanKey,
} from "../config/plans";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const currentPlan = await syncActiveSubscriptionFromShopify(admin, shop.id);

  return {
    shopDomain: shop.shopDomain,
    currentPlan,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShopExists(session.shop);

  const formData = await request.formData();
  const planKey = String(formData.get("planKey") ?? "") as PlanKey;
  const interval = (String(formData.get("interval") ?? "monthly") === "yearly"
    ? "yearly"
    : "monthly") as BillingInterval;

  if (planKey === "FREE") {
    try {
      await cancelShopifySubscription(admin, shop.id);
      return { confirmationUrl: null, downgraded: true, error: null };
    } catch (err: any) {
      return {
        confirmationUrl: null,
        downgraded: false,
        error: err?.message ?? "Failed to cancel subscription.",
      };
    }
  }

  const appUrl = (process.env.SHOPIFY_APP_URL || new URL(request.url).origin).replace(
    /\/+$/,
    "",
  );
  const returnUrl = `${appUrl}/app/pricing?shop=${encodeURIComponent(session.shop)}`;

  try {
    const confirmationUrl = await createShopifySubscription(
      admin,
      planKey,
      interval,
      returnUrl,
    );
    return { confirmationUrl, downgraded: false, error: null };
  } catch (err: any) {
    return {
      confirmationUrl: null,
      downgraded: false,
      error: err?.message ?? "Failed to start Shopify billing.",
    };
  }
};

export default function PricingPage() {
  const { currentPlan } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const isSubmitting = navigation.state === "submitting";

  useEffect(() => {
    if (actionData?.confirmationUrl) {
      window.open(actionData.confirmationUrl, "_top");
    }
  }, [actionData?.confirmationUrl]);

  return (
    <s-page heading="SmartStock Pricing">
      {actionData?.downgraded && (
        <s-banner tone="success">
          Your paid subscription has been cancelled. You are now on the Free plan.
        </s-banner>
      )}
      {actionData?.error && (
        <s-banner tone="critical">Billing error: {actionData.error}</s-banner>
      )}

      <s-section heading="Choose the right plan for your store">
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginBottom: "20px",
          }}
        >
          <div
            role="group"
            aria-label="Billing frequency"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px",
              borderRadius: "12px",
              backgroundColor: "#e2e8f0",
            }}
          >
            <button
              type="button"
              onClick={() => setInterval("monthly")}
              style={{
                border: "none",
                borderRadius: "9px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 600,
                cursor: "pointer",
                backgroundColor: interval === "monthly" ? "#ffffff" : "transparent",
                color: interval === "monthly" ? "#172554" : "#475569",
                boxShadow:
                  interval === "monthly"
                    ? "0 2px 6px rgba(15, 23, 42, 0.08)"
                    : "none",
                transition: "all 0.15s ease",
              }}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval("yearly")}
              style={{
                border: "none",
                borderRadius: "9px",
                padding: "8px 16px",
                fontSize: "0.9rem",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: interval === "yearly" ? "#ffffff" : "transparent",
                color: interval === "yearly" ? "#172554" : "#475569",
                boxShadow:
                  interval === "yearly"
                    ? "0 2px 6px rgba(15, 23, 42, 0.08)"
                    : "none",
                transition: "all 0.15s ease",
              }}
            >
              <span>Yearly</span>
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "9999px",
                  backgroundColor: "#d1fae5",
                  color: "#047857",
                }}
              >
                Get 2 Months Free
              </span>
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "16px",
            alignItems: "stretch",
          }}
        >
          {PRICING_PLANS.map((plan) => {
            const isCurrent = plan.key === currentPlan;
            const isRecommended = Boolean(plan.recommended);
            const displayPrice =
              interval === "monthly" ? plan.monthlyPrice : plan.yearlyPrice;
            const equivalentMonthly = (plan.yearlyPrice / 12).toFixed(2);

            return (
              <div
                key={plan.key}
                style={{
                  background: isRecommended
                    ? "linear-gradient(180deg, #ffffff 0%, #f0fdf4 100%)"
                    : "#ffffff",
                  border: isRecommended
                    ? "2px solid #047857"
                    : "1px solid #e2e8f0",
                  borderRadius: "16px",
                  padding: "22px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  boxShadow: isRecommended
                    ? "0 12px 28px -8px rgba(4, 120, 87, 0.18)"
                    : "0 4px 14px -4px rgba(15, 23, 42, 0.06)",
                }}
              >
                <s-stack direction="block" gap="base">
                  <s-stack
                    direction="inline"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <s-heading>{plan.name}</s-heading>
                    {isRecommended && (
                      <s-badge tone="success">Recommended</s-badge>
                    )}
                    {!isRecommended && isCurrent && (
                      <s-badge tone="info">Current Plan</s-badge>
                    )}
                  </s-stack>

                  <div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
                      <span
                        style={{
                          fontSize: "2rem",
                          fontWeight: 800,
                          color: "#172554",
                        }}
                      >
                        ${displayPrice}
                      </span>
                      <span style={{ fontSize: "0.9rem", color: "#64748b" }}>
                        /{interval === "monthly" ? "month" : "year"}
                      </span>
                    </div>
                    {interval === "yearly" && plan.yearlyPrice > 0 && (
                      <div
                        style={{
                          marginTop: "4px",
                          fontSize: "0.8rem",
                          color: "#047857",
                          fontWeight: 600,
                        }}
                      >
                        Billed annually (equivalent to ${equivalentMonthly}/month)
                      </div>
                    )}
                  </div>

                  <s-text tone="neutral">{plan.description}</s-text>

                  <div
                    style={{
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: "12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {plan.features.map((feat) => (
                      <div
                        key={feat}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          fontSize: "0.9rem",
                          color: "#1e293b",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "18px",
                            height: "18px",
                            borderRadius: "50%",
                            backgroundColor: plan.badgeBg,
                            color: plan.accentColor,
                            fontWeight: 700,
                            fontSize: "0.75rem",
                            flexShrink: 0,
                          }}
                        >
                          ✓
                        </span>
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </s-stack>

                <div style={{ marginTop: "20px" }}>
                  {isCurrent ? (
                    <s-button variant="secondary" disabled>
                      Current Plan
                    </s-button>
                  ) : (
                    <Form method="post">
                      <input type="hidden" name="planKey" value={plan.key} />
                      <input type="hidden" name="interval" value={interval} />
                      <s-button
                        type="submit"
                        variant={isRecommended ? "primary" : "secondary"}
                        disabled={isSubmitting}
                      >
                        {isSubmitting
                          ? "Processing..."
                          : plan.key === "FREE"
                            ? "Downgrade to Free"
                            : plan.ctaLabel}
                      </s-button>
                    </Form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </s-section>

      <s-section heading="Plan Comparison">
        <s-box borderWidth="base" borderRadius="base">
          <s-table>
            <s-table-header-row>
              <s-table-header>Feature</s-table-header>
              <s-table-header>Free ($0)</s-table-header>
              <s-table-header>
                Pro ({interval === "monthly" ? "$19/mo" : "$190/yr"})
              </s-table-header>
              <s-table-header>
                Business ({interval === "monthly" ? "$49/mo" : "$490/yr"})
              </s-table-header>
            </s-table-header-row>
            <s-table-body>
              {PLAN_COMPARISON_ROWS.map((row) => (
                <s-table-row key={row.feature}>
                  <s-table-cell>{row.feature}</s-table-cell>
                  <s-table-cell>{row.free}</s-table-cell>
                  <s-table-cell>{row.pro}</s-table-cell>
                  <s-table-cell>{row.business}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-box>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
