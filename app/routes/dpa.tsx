import type { MetaFunction } from "react-router";

export const meta: MetaFunction = () => {
  return [
    { title: "Data Processing Agreement — SmartStock" },
    {
      name: "description",
      content: "SmartStock Merchant Data Processing Agreement (DPA).",
    },
  ];
};

export default function DataProcessingAgreementPage() {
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
          SmartStock — Merchant Data Processing Agreement
        </div>

        <h1 style={{ margin: "0 0 0.5rem", fontSize: "2rem", fontWeight: 800 }}>
          Data Processing Agreement (DPA)
        </h1>
        <p style={{ margin: "0 0 2rem", color: "#64748b", fontSize: "0.95rem" }}>
          Effective Date: December 29, 2026
        </p>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            1. Scope &amp; Purpose of Processing
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            This Data Processing Agreement (&quot;DPA&quot;) applies to the
            processing of store and order data by SmartStock on behalf of the
            installing Shopify merchant (&quot;Merchant&quot;). SmartStock
            processes only the minimum data required to provide inventory
            tracking, stock alerts, dead-stock detection, demand insights, and
            restock forecasting.
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            2. Categories of Data Processed
          </h2>
          <ul style={{ color: "#475569", lineHeight: 1.7 }}>
            <li>
              <strong>Store &amp; Catalog Data:</strong> Shop domain, product
              titles, variants, SKUs, locations, and inventory levels.
            </li>
            <li>
              <strong>Order Analytics Data:</strong> Order IDs, order numbers,
              processed timestamps, financial/fulfillment statuses, and line-item
              quantities/prices.
            </li>
            <li>
              <strong>Data Minimization:</strong> SmartStock does not fetch,
              process, or store customer names, email addresses, phone numbers,
              or shipping/billing addresses.
            </li>
          </ul>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            3. Security &amp; Encryption
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            All data is isolated per store via authenticated Shopify shop IDs,
            transmitted over HTTPS/TLS (`sslmode=require` for database
            connections), and encrypted at rest in Neon PostgreSQL.
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            4. Subprocessors &amp; No Third-Party Sharing
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            SmartStock uses Vercel (application hosting) and Neon (PostgreSQL
            database) solely to operate the service. SmartStock never sells,
            rents, or shares merchant or order data with third parties for
            advertising or marketing.
          </p>
        </section>

        <section style={{ marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            5. Data Retention &amp; Deletion
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65 }}>
            Synchronized inventory and order records are retained only while
            SmartStock is installed on the Merchant&apos;s store. Upon app
            uninstallation and receipt of Shopify&apos;s mandatory{" "}
            <code>shop/redact</code> webhook, all associated <code>Shop</code>,{" "}
            <code>Order</code>, <code>OrderItem</code>,{" "}
            <code>InventoryRecord</code>, and <code>Session</code> records are
            permanently deleted.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "1.15rem", marginBottom: "0.5rem" }}>
            6. Contact
          </h2>
          <p style={{ color: "#475569", lineHeight: 1.65, margin: 0 }}>
            For DPA or privacy inquiries, contact{" "}
            <a
              href="mailto:lavishacraftech@gmail.com"
              style={{ color: "#047857", fontWeight: 600 }}
            >
              lavishacraftech@gmail.com
            </a>{" "}
            or review our{" "}
            <a href="/privacy" style={{ color: "#047857", fontWeight: 600 }}>
              Privacy Policy
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
