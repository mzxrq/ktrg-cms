import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { LoginMethods } from "@/components/settings/LoginMethods";
import { SignInPrompt } from "@/components/SignInPrompt";
import { initLingui } from "@/i18n/server";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`ログイン方法`) };
}

// The passkeys of the signed-in account (WBS 3.1.8, 3.3.5): see them, add this phone's, remove one.
export default async function PasskeysPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const i18n = await initLingui();
  const viewer = await getViewer(searchParams);

  return (
    <div className="page-narrow flex flex-col gap-6 px-4 pt-2">
      <BackLink href="/profile">
        <Trans>プロフィール</Trans>
      </BackLink>
      <h1 className="font-serif text-3xl font-bold text-accent">
        <Trans>ログイン方法</Trans>
      </h1>
      {viewer.signedIn ? (
        <>
          <p className="text-lg">
            <Trans>設定すると、次回から顔認証や指紋認証（パスキー）を使って、メールの認証コードなしで素早くログインできます。</Trans>
          </p>
          <LoginMethods locale={i18n.locale} staff={viewer.role === "admin" || viewer.role === "editor"} />
        </>
      ) : (
        <SignInPrompt />
      )}
    </div>
  );
}
