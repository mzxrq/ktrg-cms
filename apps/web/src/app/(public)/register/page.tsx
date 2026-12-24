import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { RegisterFlow } from "@/components/auth/RegisterFlow";
import { safeNextPath } from "@/lib/auth-flow";
import { listRoutes } from "@/lib/content";
import { ssoProvidersOnServer } from "@/lib/sso-server";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

type Props = { searchParams: Promise<{ next?: string; as?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`新規登録`) };
}

export default async function RegisterPage({ searchParams }: Props) {
  await initLingui();
  const [params, viewer, providers, routes] = await Promise.all([searchParams, getViewer(searchParams), ssoProvidersOnServer(), listRoutes()]);
  const home = "/";
  const next = safeNextPath(params.next, home);
  if (viewer.signedIn) redirect(next);
  const photoUrl = routes.find((r) => r.status === "ready" && r.photoUrl)?.photoUrl ?? null;

  return (
    <div className="flex flex-col gap-6 px-4">
      <BackLink href={home}>
        <Trans>ホーム</Trans>
      </BackLink>
      <RegisterFlow next={next} loginHref={`/login?next=${encodeURIComponent(next)}`} providers={providers} photoUrl={photoUrl} />
    </div>
  );
}
