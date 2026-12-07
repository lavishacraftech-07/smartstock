interface DistributionSegment {
  label: string;
  count: number;
  color: string;
}

interface StockDistributionBarProps {
  inStock: number;
  lowStock: number;
  outOfStock: number;
  overstocked: number;
}

/**
 * Renders a clean horizontal segmented bar chart showing overall inventory
 * distribution across stock statuses using the SmartStock color system.
 */
export function StockDistributionBar({
  inStock,
  lowStock,
  outOfStock,
  overstocked,
}: StockDistributionBarProps) {
  const segments: DistributionSegment[] = [
    { label: "In Stock", count: inStock, color: "#108043" },
    { label: "Low Stock", count: lowStock, color: "#b98900" },
    { label: "Out of Stock", count: outOfStock, color: "#d72c0d" },
    { label: "Overstocked", count: overstocked, color: "#005bd3" },
  ];

  const total = segments.reduce((sum, s) => sum + s.count, 0);

  if (total === 0) {
    return (
      <s-text tone="neutral">
        No inventory records yet. Sync your Shopify catalog to see stock distribution.
      </s-text>
    );
  }

  return (
    <s-stack direction="block" gap="base">
      <div
        style={{
          display: "flex",
          height: "14px",
          width: "100%",
          borderRadius: "7px",
          overflow: "hidden",
          backgroundColor: "#e4e5e7",
        }}
      >
        {segments.map((seg) => {
          if (seg.count === 0) return null;
          const pct = (seg.count / total) * 100;
          return (
            <div
              key={seg.label}
              title={`${seg.label}: ${seg.count} (${pct.toFixed(1)}%)`}
              style={{
                width: `${pct}%`,
                backgroundColor: seg.color,
              }}
            />
          );
        })}
      </div>

      <s-stack direction="inline" gap="large">
        {segments.map((seg) => {
          const pct = ((seg.count / total) * 100).toFixed(0);
          return (
            <s-stack key={seg.label} direction="inline" gap="small" alignItems="center">
              <span
                style={{
                  display: "inline-block",
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  backgroundColor: seg.color,
                }}
              />
              <s-text>
                {seg.label}: <strong>{seg.count}</strong> ({pct}%)
              </s-text>
            </s-stack>
          );
        })}
      </s-stack>
    </s-stack>
  );
}
