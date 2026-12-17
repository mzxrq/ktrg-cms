import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { AdminShell } from "@/components/admin/AdminShell";
import { StaffCheck } from "@/components/admin/StaffCheck";
import { initLingui } from "@/i18n/server";
import { adminAccess } from "@/lib/admin/access";
import { apiGet } from "@/lib/admin/admin-fetch";
import { pick } from "@/lib/admin/lists/config";
import { adminLists } from "@/lib/admin/lists/server";
import { getViewer } from "@/lib/viewer";

// Search engines have no business here (robots.txt says so too).
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The admin area. Signed-out visitors go to log in and come back; a signed-in account that is not an admin is told
 * so, with a way home. This only decides what is shown: the API checks the role again on every call.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const i18n = await initLingui();
  const viewer = await getViewer();
  const access = adminAccess(viewer);

  if (access === "login") {
    redirect(`/login?next=${encodeURIComponent("/admin/routes")}`);
  }

  if (access === "forbidden") {
    return (
      <main id="main" className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-6">
        <h1 className="text-3xl font-bold">
          <Trans>このページを見る権限がありません</Trans>
        </h1>
        <p className="text-lg">
          <Trans>管理画面は権限のあるスタッフのみ利用できます。権限が必要な場合は管理者へご連絡ください。</Trans>
        </p>
        <Link href="/" className="tap-target inline-flex items-center text-lg font-bold text-accent underline underline-offset-4">
          <Trans>ホームへ戻る</Trans>
        </Link>
      </main>
    );
  }

  // The API refuses every admin call until this is passed; this only shows the screen for it.
  const check = await apiGet<{ checked?: boolean }>("/auth/staff-check");
  if (check.body?.checked === false) return <StaffCheck />;

  // The generic lists (described by the API) join the menu by themselves.
  const metas = (await adminLists()) ?? [];
  const lists = metas.map((l) => ({ key: l.key, title: pick(l.title, i18n.locale) }));
  return (
    <AdminShell name={viewer.name} avatarUrl={viewer.avatarUrl ?? null} role={viewer.role === "admin" || viewer.role === "editor" ? viewer.role : null} lists={lists} metas={metas}>
      {children}
    </AdminShell>
  );
}
