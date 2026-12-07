import type { Metadata } from "next";

/** The search and sharing words a post or page may carry (2026-12-07, user); every one optional. */
export interface SeoFields {
  seoTitleJa?: string | null;
  seoTitleEn?: string | null;
  seoDescriptionJa?: string | null;
  seoDescriptionEn?: string | null;
  shareImageUrl?: string | null;
}

const inLocale = (locale: string, ja: string | null | undefined, en: string | null | undefined) => (locale !== "ja" && en ? en : ja) || undefined;

/**
 * A post's or page's metadata: the words written for search and sharing, else its own title (and no description, so the
 * search engine picks one); the sharing picture when there is one. One copy for posts and pages.
 */
export function seoMetadata(locale: string, item: SeoFields, title: string | undefined, fallbackImage?: string | null): Metadata {
  const shownTitle = inLocale(locale, item.seoTitleJa, item.seoTitleEn) ?? title;
  const description = inLocale(locale, item.seoDescriptionJa, item.seoDescriptionEn);
  const image = item.shareImageUrl || fallbackImage || undefined;
  return {
    title: shownTitle,
    ...(description ? { description } : {}),
    openGraph: { ...(shownTitle ? { title: shownTitle } : {}), ...(description ? { description } : {}), ...(image ? { images: [image] } : {}) },
  };
}
