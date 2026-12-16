import { AnalyticsConsentSwitch } from "@/components/AnalyticsConsent";
import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { PrefsForm } from "@/components/settings/PrefsForm";
import { initLingui } from "@/i18n/server";
import { getPrefs } from "@/lib/server-prefs";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`表示設定`) };
}

// What the visitor can change for themselves: how big the text and buttons are, and how the map
// shows places. (The map style is chosen by an admin, in the admin area.)
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  await initLingui();
  const home = "/";
  const [viewer, prefs] = await Promise.all([getViewer(searchParams), getPrefs()]);

  return (
    <div className="page-narrow flex flex-col gap-6 px-4 pt-2">
      <BackLink href={home}>
        <Trans>ホーム</Trans>
      </BackLink>
      <h1 className="font-serif text-3xl font-bold text-accent">
        <Trans>表示設定</Trans>
      </h1>
      <PrefsForm initial={prefs} signedIn={viewer.signedIn} mode="settings" next={home} />
      <AnalyticsConsentSwitch />
    </div>
  );
}
