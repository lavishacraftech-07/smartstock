import type { MetaFunction } from "react-router";

export const meta: MetaFunction = () => {
  return [
    { title: "Privacy Policy — SmartStock" },
    {
      name: "description",
      content: "SmartStock Shopify App Privacy Policy and GDPR data handling.",
    },
  ];
};

export default function PrivacyPolicyPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#f3f7fb",
        color: "#172554",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif',
        padding: "2.5rem 1.25rem",
      }}
    >
      <main
        style={{
          maxWidth: "820px",
          margin: "0 auto",
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "16px",
          padding: "2.25rem",
          boxShadow: "0 10px 30px -10px rgba(23, 37, 84, 0.08)",
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding: "4px 12px",
            borderRadius: "9999px",
            backgroundColor: "#d1fae5",
            color: "#047857",
            fontSize: "0.8rem",
            fontWeight: 600,
            marginBottom: "1rem",
          }}
        >
          SmartStock — Shopify Inventory Management
        </div>

        <h1
          style={{
            margin: "0 0 0.5rem",
            fontSize: "2rem",
            fontWeight: 800,
            color: "#172554",
          }}
        >
          Privacy Policy
        </h1>
        <p style={{ margin: "0 0 2rem", color: "#64748b", fontSize: "0.95rem" }}>
          Last updated: December 26, 2026
        </p>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", color: "#172554", marginBottom: "0.5rem" }}>
            1. Information We Collect
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            When you install SmartStock on your Shopify store, we access only the
            store data required to provide inventory management, alerts, demand
            insights, and forecasting:
          </p>
          <ul style={{ color: "#475569", lineHeight: 1.7 }}>
            <li>Store domain and basic shop settings (currency, timezone).</li>
            <li>Product, variant, SKU, and inventory level data across locations.</li>
            <li>Order line-item quantities and timestamps for demand and dead-stock analytics.</li>
          </ul>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            SmartStock follows data minimization and does not store customer
            personal identifiable information (such as customer names, emails, or
            shipping addresses).
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", color: "#172554", marginBottom: "0.5rem" }}>
            2. How We Use Your Data
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            Your store data is used strictly to synchronize inventory levels,
            generate low-stock and out-of-stock alerts, detect dead stock, and
            compute demand forecasts for your store. We never sell or share your
            data with third parties.
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", color: "#172554", marginBottom: "0.5rem" }}>
            3. Data Isolation &amp; Security
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            All records in SmartStock are strictly isolated per Shopify store
            using your authenticated shop identifier and encrypted HTTPS
            connections.
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", color: "#172554", marginBottom: "0.5rem" }}>
            4. Data Retention, Consent &amp; GDPR Compliance
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            Synchronized product, inventory, and order records are retained only
            while SmartStock is installed on your store. SmartStock does not
            collect customer PII or share data with third parties for marketing
            or advertising. SmartStock implements Shopify&apos;s mandatory
            privacy webhooks (<code>customers/data_request</code>,{" "}
            <code>customers/redact</code>, and <code>shop/redact</code>): upon
            receiving <code>shop/redact</code>, all <code>Shop</code>,{" "}
            <code>Order</code>, <code>OrderItem</code>,{" "}
            <code>InventoryRecord</code>, and <code>Session</code> records for
            your store are permanently deleted.
          </p>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            Merchants can also review our{" "}
            <a href="/dpa" style={{ color: "#047857", fontWeight: 600 }}>
              Merchant Data Processing Agreement (DPA)
            </a>
            .
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "1.15rem", color: "#172554", marginBottom: "0.5rem" }}>
            5. Contact Us
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65, margin: 0 }}>
            If you have any questions about this Privacy Policy or your store
            data, please contact us at{" "}
            <a
              href="mailto:lavishacraftech@gmail.com"
              style={{ color: "#047857", fontWeight: 600 }}
            >
              lavishacraftech@gmail.com
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
