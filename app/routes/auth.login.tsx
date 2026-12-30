import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";

import { login } from "../shopify.server";

// Older app links or cached login forms can still request /auth/login.
// Send GET requests back to the app's login page instead of allowing the
// catch-all auth route to call authenticate.admin() for the login path.
export const loader = ({ request }: LoaderFunctionArgs) => {
  return redirect(`/${new URL(request.url).search}`);
};

// Keep old POSTed login forms working during deployment/cache transitions.
export const action = async ({ request }: ActionFunctionArgs) => {
  const result = await login(request);
  if (result) {
    return redirect("/");
  }
  return null;
};
