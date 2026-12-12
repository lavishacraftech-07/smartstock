import { useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";
import prisma from "../../db.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  const installedShop = await prisma.shop.findFirst({
    where: { isInstalled: true },
    orderBy: { updatedAt: "desc" },
    select: { shopDomain: true, name: true },
  });

  return {
    showForm: Boolean(login),
    connectedShop: installedShop,
  };
};

export default function App() {
  const { showForm, connectedShop } = useLoaderData<typeof loader>();
  const [showSwitchForm, setShowSwitchForm] = useState(false);
  const [shopInput, setShopInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const trimmed = shopInput.trim().toLowerCase();
    if (!trimmed.endsWith(".myshopify.com") || trimmed.length <= ".myshopify.com".length) {
      e.preventDefault();
      setValidationError("Please enter a valid Shopify domain (e.g. my-store.myshopify.com).");
      return;
    }
    setValidationError(null);
  };

  return (
    <div className={styles.index}>
      <div className={styles.bgGlowTop} aria-hidden="true" />
      <div className={styles.bgGlowBottom} aria-hidden="true" />

      <header className={styles.header}>
        <div className={styles.brand}>
          <div className={styles.brandIcon} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7L12 3L20 7V17L12 21L4 17V7Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M12 12L20 7M12 12V21M12 12L4 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className={styles.brandName}>SmartStock</span>
        </div>
        <span className={styles.headerPill}>Built for Shopify</span>
      </header>

      <main className={styles.content}>
        <section className={styles.hero}>
          <span className={styles.badge}>
            <span className={styles.badgeDot} />
            Smart Shopify Inventory Management
          </span>
          <h1 className={styles.heading}>
            Never run out of{" "}
            <span className={styles.headingAccent}>best-sellers</span> again.
          </h1>
          <p className={styles.text}>
            Real-time inventory tracking, intelligent low-stock alerts, dead-stock
            detection, and demand forecasting—designed for modern Shopify merchants.
          </p>
        </section>

        {connectedShop && !showSwitchForm ? (
          <section className={styles.card}>
            <div className={styles.connectedBox}>
              <div className={styles.connectedInfo}>
                <span className={styles.connectedBadge}>
                  <span className={styles.badgeDot} />
                  Connected
                </span>
                <div className={styles.connectedName}>
                  {connectedShop.name || connectedShop.shopDomain}
                </div>
                <div className={styles.connectedDomain}>
                  {connectedShop.shopDomain}
                </div>
              </div>
              <div className={styles.connectedActions}>
                <Form method="post" action="/auth/login">
                  <input type="hidden" name="shop" value={connectedShop.shopDomain} />
                  <button className={styles.button} type="submit">
                    Continue to Dashboard
                    <span className={styles.buttonArrow} aria-hidden="true">→</span>
                  </button>
                </Form>
                {showForm && (
                  <button
                    type="button"
                    className={styles.secondaryLink}
                    onClick={() => setShowSwitchForm(true)}
                  >
                    Connect a different store
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : (
          showForm && (
            <section className={styles.card}>
              <Form
                className={styles.form}
                method="post"
                action="/auth/login"
                onSubmit={handleSubmit}
              >
                <label className={styles.label}>
                  <span className={styles.labelTitle}>Connect your Shopify store</span>
                  <div className={styles.inputWrapper}>
                    <span className={styles.inputIcon} aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M3 9L5 4H19L21 9M3 9V20H21V9M3 9H21M9 14H15"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <input
                      className={styles.input}
                      type="text"
                      name="shop"
                      value={shopInput}
                      onChange={(e) => {
                        setShopInput(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder="my-store.myshopify.com"
                      required
                    />
                  </div>
                  {validationError ? (
                    <span className={styles.errorText}>{validationError}</span>
                  ) : (
                    <span className={styles.hint}>
                      Enter your <code>.myshopify.com</code> domain to launch SmartStock
                    </span>
                  )}
                </label>
                <button className={styles.button} type="submit">
                  Connect Store
                  <span className={styles.buttonArrow} aria-hidden="true">→</span>
                </button>
              </Form>
              {connectedShop && (
                <button
                  type="button"
                  className={styles.secondaryLink}
                  onClick={() => setShowSwitchForm(false)}
                >
                  ← Back to {connectedShop.shopDomain}
                </button>
              )}
            </section>
          )
        )}

        <ul className={styles.list}>
          <li className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconEmerald}`} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 9V13M12 17H12.01M10.29 3.86L1.82 18A2 2 0 003.53 21H20.47A2 2 0 0022.18 18L13.71 3.86A2 2 0 0010.29 3.86Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h2 className={styles.featureTitle}>Low &amp; Out-of-Stock Alerts</h2>
            <p className={styles.featureDesc}>
              Get instant visibility into products dropping below minimum thresholds
              before you lose sales.
            </p>
          </li>

          <li className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconSky}`} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M3 3V21H21M7 16L12 11L15 14L20 9"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h2 className={styles.featureTitle}>Dead Stock &amp; Demand Insights</h2>
            <p className={styles.featureDesc}>
              Spot slow-moving inventory tying up cash and track fast-moving products
              across your store.
            </p>
          </li>

          <li className={styles.featureCard}>
            <div className={`${styles.featureIcon} ${styles.iconNavy}`} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2V6M12 18V22M4.93 4.93L7.76 7.76M16.24 16.24L19.07 19.07M2 12H6M18 12H22M4.93 19.07L7.76 16.24M16.24 7.76L19.07 4.93"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h2 className={styles.featureTitle}>Inventory Forecasting</h2>
            <p className={styles.featureDesc}>
              Estimate days of stock remaining based on real order velocity and
              recent sales trends.
            </p>
          </li>
        </ul>
      </main>
    </div>
  );
}
