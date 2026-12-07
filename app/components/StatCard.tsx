type StatTone = "info" | "success" | "warning" | "critical" | "neutral";

interface StatCardProps {
  title: string;
  value: number | string;
  subtitle?: string;
  tone?: StatTone;
  badgeLabel?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  tone = "neutral",
  badgeLabel,
}: StatCardProps) {
  return (
    <s-box
      padding="base"
      borderWidth="base"
      borderRadius="base"
      background="subdued"
    >
      <s-stack direction="block" gap="small">
        <s-stack direction="inline" justifyContent="space-between" alignItems="center">
          <s-text tone="neutral">{title}</s-text>
          {badgeLabel && <s-badge tone={tone}>{badgeLabel}</s-badge>}
        </s-stack>
        <s-heading>{value}</s-heading>
        {subtitle && <s-text tone="neutral">{subtitle}</s-text>}
      </s-stack>
    </s-box>
  );
}
