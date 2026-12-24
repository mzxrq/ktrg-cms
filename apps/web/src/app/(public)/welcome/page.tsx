import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { WelcomeFlow } from "@/components/settings/WelcomeFlow";
import { initLingui } from "@/i18n/server";
import { safeNextPath } from "@/lib/auth-flow";
import { getPrefsState } from "@/lib/server-prefs";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`初期設定`) };
}

// The first screens after registering: the name and the size of the text, then a few optional questions. Everything here
// can be changed later.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string; as?: string }> }) {
  await initLingui();
  const [params, viewer, prefsState] = await Promise.all([searchParams, getViewer(searchParams), getPrefsState()]);
  const prefs = prefsState.effective;
  const next = safeNextPath(params.next, "/");
  // Done once, not shown again: going back would only repeat what 設定 already offers. A signed-in visitor counts only the
  // account's copy, so a guest who set things up on this phone still gets the new account's questions after registering.
  if (prefsState.signedIn ? prefsState.account?.setupDone : prefsState.device?.setupDone) redirect(next);
  const askAbout = viewer.signedIn && viewer.origin === null && viewer.ageRange === null && viewer.gender === null && viewer.foundVia === null;

  return (
    <div className="page-form flex flex-col gap-6 px-4 pt-2">
      <WelcomeFlow initial={prefs} signedIn={viewer.signedIn} next={next} askAbout={askAbout} name={viewer.signedIn ? viewer.name : null} />
    </div>
  );
}
