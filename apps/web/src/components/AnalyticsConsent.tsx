"use client";

import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { GTM_ID, readConsent, saveConsent, subscribeConsent, tagAllowedOn, type Consent } from "@/lib/analytics-consent";

/** The visitor's choice; `onServer` stands in while the server renders (undefined: nothing is drawn until the browser knows). */
function useConsent(onServer?: null): Consent | null | undefined {
  return useSyncExternalStore(subscribeConsent, readConsent, () => onServer);
}

/**
 * Google Tag Manager (GA4) after a yes, on public pages other than sign-in and personal ones; and the banner asking
 * for that yes: on a phone the first thing on the page, over the header, so it covers no button (2026-12-23); from a tablet
 * up a card in the corner. `ask`: the server saw no choice yet, so it draws the banner and the page does not jump. Without NEXT_PUBLIC_GTM_ID neither is drawn. Public layout only, never admin or staff.
 */
export function AnalyticsConsent({ ask }: { ask: boolean }) {
  const { t } = useLingui();
  const pathname = usePathname() ?? "/";
  const consent = useConsent(ask ? null : undefined);
  if (!GTM_ID || consent === undefined) return null;

  if (consent === "granted") {
    return tagAllowedOn(pathname) ? (
      <>
        <Script id="gtm-start" strategy="afterInteractive">{"window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});"}</Script>
        <Script id="gtm" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} />
      </>
    ) : null;
  }
  if (consent === "denied") return null;

  return (
    // On a phone the map fills the screen to every edge: it asks on the next page instead.
    <div role="region" aria-label={t`アクセス解析`} className={`${pathname === "/map" ? "hidden md:flex" : "flex"} flex-col gap-3 border-b border-line/30 bg-paper px-4 py-3 md:fixed md:bottom-4 md:right-4 md:z-30 md:max-w-md md:rounded-lg md:border-0 md:shadow-2xl md:ring-1 md:ring-line/30 print:hidden`}>
      <p className="text-base leading-relaxed">
        <Trans>サイトの改善のため、Googleアナリティクスによるアクセス解析用のCookieを使用しています。</Trans>{" "}
        <Link href="/privacy" className="underline">
          <Trans>プライバシーポリシー</Trans>
        </Link>
      </p>
      <div className="flex gap-2">
        {/* The same weight for both answers: no is as easy as yes. */}
        <button type="button" onClick={() => saveConsent("granted")} className={buttonStyle("secondary", "sm", "flex flex-1")}>
          <Trans>許可する</Trans>
        </button>
        <button type="button" onClick={() => saveConsent("denied")} className={buttonStyle("secondary", "sm", "flex flex-1")}>
          <Trans>許可しない</Trans>
        </button>
      </div>
    </div>
  );
}

/** The same choice as a switch, to change it later (settings and the privacy policy). */
export function AnalyticsConsentSwitch() {
  const { t } = useLingui();
  const consent = useConsent();
  if (!GTM_ID || consent === undefined) return null;
  const gpc = consent === "denied" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  return (
    <label className="tap-target flex cursor-pointer items-center gap-4 rounded-lg bg-surface px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{t`アクセス解析（Googleアナリティクス）`}</span>
        <span className="mt-0.5 block text-base text-muted">
          {gpc ? t`ブラウザのGlobal Privacy Controlが有効なため、使用しません。` : t`この端末のみ有効です。`}
        </span>
      </span>
      <input type="checkbox" role="switch" disabled={gpc} checked={consent === "granted"} onChange={(e) => saveConsent(e.target.checked ? "granted" : "denied")} className="shrink-0" />
    </label>
  );
}
