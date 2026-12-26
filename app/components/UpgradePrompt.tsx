import type { PlanKey } from "../config/plans";

interface UpgradePromptProps {
  featureName: string;
  requiredPlan: Exclude<PlanKey, "FREE">;
  currentPlan: PlanKey;
}

export function UpgradePrompt({
  featureName,
  requiredPlan,
  currentPlan,
}: UpgradePromptProps) {
  const planLabel = requiredPlan === "PRO" ? "Pro ($19/month)" : "Business ($49/month)";

  return (
    <s-section heading={`${featureName} — Upgrade Required`}>
      <s-box padding="large" borderWidth="base" borderRadius="base">
        <s-stack direction="block" gap="base">
          <s-banner tone="info">
            You are currently on the <strong>{currentPlan}</strong> plan.{" "}
            <strong>{featureName}</strong> requires the{" "}
            <strong>{planLabel}</strong> plan or higher.
          </s-banner>
          <s-text tone="neutral">
            Upgrade your SmartStock subscription to unlock {featureName.toLowerCase()} and scale your inventory operations.
          </s-text>
          <s-button variant="primary" href="/app/pricing">
            View Pricing &amp; Upgrade
          </s-button>
        </s-stack>
      </s-box>
    </s-section>
  );
}
