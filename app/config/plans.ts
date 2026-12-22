export type PlanKey = "FREE" | "PRO" | "BUSINESS";
export type BillingInterval = "monthly" | "yearly";

export interface PricingPlan {
  key: PlanKey;
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  description: string;
  ctaLabel: string;
  recommended?: boolean;
  accentColor: string;
  badgeBg: string;
  features: string[];
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    key: "FREE",
    name: "Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    description: "Suitable for merchants starting with SmartStock.",
    ctaLabel: "Current Plan",
    accentColor: "#047857",
    badgeBg: "#D1FAE5",
    features: [
      "Basic inventory tracking",
      "Product and variant inventory overview",
      "Shopify store synchronization",
      "Basic inventory dashboard",
      "Basic low-stock alerts",
      "Out-of-stock alerts",
      "Product search and filtering",
      "Basic stock adjustment",
    ],
  },
  {
    key: "PRO",
    name: "Pro",
    monthlyPrice: 19,
    yearlyPrice: 190,
    description: "Complete visibility for growing Shopify stores.",
    ctaLabel: "Upgrade to Pro",
    recommended: true,
    accentColor: "#047857",
    badgeBg: "#D1FAE5",
    features: [
      "Everything in Free",
      "Advanced low-stock alerts",
      "Multi-location inventory management",
      "Dead stock detection",
      "Demand insights (30-day orders)",
      "Fast-moving and slow-moving product analysis",
      "Inventory history",
      "Advanced inventory analytics",
    ],
  },
  {
    key: "BUSINESS",
    name: "Business",
    monthlyPrice: 49,
    yearlyPrice: 490,
    description: "Designed for scaling Shopify businesses.",
    ctaLabel: "Upgrade to Business",
    accentColor: "#0284C7",
    badgeBg: "#E0F2FE",
    features: [
      "Everything in Pro",
      "Advanced inventory forecasting",
      "Reorder recommendations",
      "Advanced demand analysis",
      "Enhanced inventory monitoring",
      "Advanced stock planning",
      "Priority support",
    ],
  },
];

export const PLAN_COMPARISON_ROWS: Array<{
  feature: string;
  free: string;
  pro: string;
  business: string;
}> = [
  { feature: "Basic Inventory Tracking & Overview", free: "Included", pro: "Included", business: "Included" },
  { feature: "Shopify Store Synchronization", free: "Included", pro: "Included", business: "Included" },
  { feature: "Out-of-Stock Alerts", free: "Included", pro: "Included", business: "Included" },
  { feature: "Product Search, Filtering & Stock Adjustment", free: "Included", pro: "Included", business: "Included" },
  { feature: "Low-Stock Alerts", free: "Basic", pro: "Advanced", business: "Advanced" },
  { feature: "Multi-Location Inventory Management", free: "—", pro: "Included", business: "Included" },
  { feature: "Dead Stock Detection", free: "—", pro: "Included", business: "Included" },
  { feature: "Demand Insights (30-Day Orders)", free: "—", pro: "Included", business: "Advanced" },
  { feature: "Fast & Slow-Moving Product Analysis", free: "—", pro: "Included", business: "Included" },
  { feature: "Inventory History & Analytics", free: "—", pro: "Included", business: "Included" },
  { feature: "Inventory Forecasting & Reorder Recommendations", free: "—", pro: "—", business: "Included" },
  { feature: "Enhanced Monitoring & Stock Planning", free: "—", pro: "—", business: "Included" },
  { feature: "Priority Support", free: "—", pro: "—", business: "Included" },
];
