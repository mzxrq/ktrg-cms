"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isServerCode } from "@/lib/api-error";
import type { AuthFailure } from "@/lib/auth-flow";
import { AuthError } from "./authUi";

/**
 * A Google/LINE/Apple re-check (the fresh login step) leaves the page and comes back with `?sso_error=<code>` when it
 * failed. Pages other than the login settings (which read it in SsoMethods) show it here, read once and then dropped from
 * the address so a reload does not repeat it.
 */
export function SsoReturnError() {
  const query = useSearchParams();
  const [error] = useState<AuthFailure | null>(() => {
    const code = query.get("sso_error");
    return isServerCode(code) ? code : null;
  });
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.has("sso_error") || q.has("sso")) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  return <AuthError code={error} />;
}
