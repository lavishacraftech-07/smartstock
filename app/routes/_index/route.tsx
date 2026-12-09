import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <div className={styles.hero}>
          <span className={styles.badge}>Shopify Inventory Intelligence</span>
          <h1 className={styles.heading}>SmartStock</h1>
          <p className={styles.text}>
            Real-time inventory tracking, low-stock alerts, dead-stock
            detection, and demand forecasting for your Shopify store.
          </p>
        </div>

        {showForm && (
          <div className={styles.card}>
            <Form className={styles.form} method="post" action="/auth/login">
              <label className={styles.label}>
                <span className={styles.labelTitle}>Store domain</span>
                <input
                  className={styles.input}
                  type="text"
                  name="shop"
                  placeholder="my-store.myshopify.com"
                  required
                />
                <span className={styles.hint}>
                  Enter your Shopify store domain to open SmartStock
                </span>
              </label>
              <button className={styles.button} type="submit">
                Connect Store
              </button>
            </Form>
          </div>
        )}

        <ul className={styles.list}>
          <li className={styles.featureCard}>
            <div className={styles.featureTitle}>Low &amp; Out-of-Stock Alerts</div>
            <p className={styles.featureDesc}>
              Get instant visibility into products dropping below minimum
              thresholds before you lose sales.
            </p>
          </li>
          <li className={styles.featureCard}>
            <div className={styles.featureTitle}>Dead Stock &amp; Demand Insights</div>
            <p className={styles.featureDesc}>
              Spot slow-moving inventory and track fast-moving products across
              all your Shopify locations.
            </p>
          </li>
          <li className={styles.featureCard}>
            <div className={styles.featureTitle}>Inventory Forecasting</div>
            <p className={styles.featureDesc}>
              Estimate days of stock remaining based on real order velocity and
              recent sales trends.
            </p>
          </li>
        </ul>
      </div>
    </div>
  );
}
