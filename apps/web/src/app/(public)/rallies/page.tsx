import type { Metadata } from "next";
import { CheckOfficial } from "@/components/CheckOfficial";
import Link from "next/link";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { EmptyState } from "@/components/EmptyState";
import { Notice } from "@/components/Notice";
import { FeaturedRally, RallyCard, RallyHero } from "@/components/RallyViews";
import { SectionBanner } from "@/components/SectionBanner";
import { SignInPrompt } from "@/components/SignInPrompt";
import { listRallies, listRoutes } from "@/lib/content";
import { otherRallies, pickFeatured } from "@/lib/rally-model";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

// The rally page (the stamps live inside each rally): the rally you stamped in most recently (with how many
// are left), and below it every other published rally. The rallies come from GET /rallies; sample content stands in only
// in development when none are published.
export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`スタンプラリー`) };
}

export default async function StampsPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const i18n = await initLingui();
  const [viewer, rallies, routes] = await Promise.all([getViewer(searchParams), listRallies(), listRoutes()]);
  const featured = pickFeatured(rallies);
  const others = otherRallies(rallies, featured);

  return (
    <div className="flex flex-col gap-6 pt-2 wide:pt-0">
      {/* The title, with the badges and how to play to its side ("?"): how to play lives here, with the stamps, and nowhere else. */}
      {/* On a phone or tablet the top bar carries the title (as on the course list); the heading stays for screen readers and a desktop.
          On a tablet the bar draws バッジ and ? (SiteHeader), so they are left out here; the heading stays for screen readers. */}
      <div className="flex items-center justify-end gap-3 px-4 md:-mb-6 wide:mb-0 wide:justify-start">
        <h1 className="min-w-0 flex-1 font-serif text-3xl font-bold text-accent wide:text-4xl sr-only wide:not-sr-only">
          <Trans>スタンプラリー</Trans>
        </h1>
        <Link href="/badges" className="tap-target inline-flex items-center md:hidden wide:inline-flex rounded-full bg-surface px-5 text-xl font-bold text-accent">
          <Trans>バッジ</Trans>
        </Link>
        <Link
          href="/guide"
          aria-label={i18n._(msg`ガイド`)}
          className="tap-target inline-flex size-12 items-center justify-center md:hidden wide:inline-flex rounded-full bg-surface text-2xl font-bold text-accent"
        >
          ?
        </Link>
      </div>

      {/* A wide screen uses its width (2026-11-16, user: it was the phone page made big): how it works and signing in on the
          left, your rally on the right; the other rallies below, side by side. */}
      <div className="flex flex-col gap-6 wide:grid wide:grid-cols-2 wide:items-start">
        <div className="flex flex-col gap-6">
          <RallyHero />
          {/* Signed out: a reason to sign in and the rallies, never a false "0 stamps". */}
          {viewer.signedIn ? null : <SignInPrompt compact />}
        </div>
        {featured ? <FeaturedRally rally={featured} locale={i18n.locale} account={viewer.signedIn} routes={routes} /> : null}
        {rallies.length === 0 ? (
          <EmptyState title={<Trans>スタンプラリーは準備中です。</Trans>}>
            <Trans>公開され次第、ここにスタンプラリーが表示されます。</Trans>
          </EmptyState>
        ) : null}
      </div>

      {others.length > 0 ? (
        <section className="flex flex-col gap-3 px-4">
          <SectionBanner>
            <Trans>スタンプラリー一覧</Trans>
          </SectionBanner>
          <ul className="list-in grid gap-3 wide:grid-cols-2 wide:gap-4 2xl:grid-cols-3">
            {others.map((rally) => (
              <RallyCard key={rally.id} rally={rally} locale={i18n.locale} account={viewer.signedIn} routes={routes} />
            ))}
          </ul>
        </section>
      ) : null}

      <Notice>
        <CheckOfficial />
      </Notice>
    </div>
  );
}
