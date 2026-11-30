import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { DeviceList } from "@/components/settings/DeviceList";
import { SignInPrompt } from "@/components/SignInPrompt";
import { initLingui } from "@/i18n/server";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`ログイン中の端末`) };
}

// The devices signed in to this account (audit 41): see them, sign out a lost or unknown one.
export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const i18n = await initLingui();
  const viewer = await getViewer(searchParams);

  return (
    <div className="page-narrow flex flex-col gap-6 px-4 pt-2">
      <BackLink href="/profile">
        <Trans>プロフィール</Trans>
      </BackLink>
      <h1 className="font-serif text-3xl font-bold text-accent">
        <Trans>ログイン中の端末</Trans>
      </h1>
      {viewer.signedIn ? (
        <>
          <p className="text-lg">
            <Trans>このアカウントでログインしている端末の一覧です。見覚えのない端末や紛失した端末はログアウトできます。</Trans>
          </p>
          <DeviceList locale={i18n.locale} />
        </>
      ) : (
        <SignInPrompt />
      )}
    </div>
  );
}
