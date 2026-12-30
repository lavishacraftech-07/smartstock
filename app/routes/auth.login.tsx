import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";

// Shopify reserves /auth/login for its login flow. Redirect old links to the
// app's own store-login page instead of sending this path to auth.$.tsx.
export const loader = ({ request }: LoaderFunctionArgs) => {
  return redirect(`/${new URL(request.url).search}`);
};
