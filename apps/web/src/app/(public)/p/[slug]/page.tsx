import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CustomPageView } from "@/components/pages/PageViews";
import { initLingui } from "@/i18n/server";
import { customPage, customPageIn, customPageLookup } from "@/lib/page-text-server";
import { inlinePlaces, listPlaces } from "@/lib/content";
import { seoMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const i18n = await initLingui();
  const page = await customPage((await params).slug);
  return page ? seoMetadata(i18n.locale, page, customPageIn(page, i18n.locale).title) : {};
}

// A page an editor made in the admin (管理 > ページ > 新しいページ). Only published ones are found; an address the page had
// before sends the visitor on to where it is now (2026-12-07).
export default async function CustomPage({ params }: { params: Promise<{ slug: string }> }) {
  const i18n = await initLingui();
  const [{ page, movedTo }, places] = await Promise.all([params.then((p) => customPageLookup(p.slug)), listPlaces()]);
  if (!page) {
    if (movedTo) permanentRedirect(`/p/${encodeURIComponent(movedTo)}`);
    notFound();
  }
  return <CustomPageView {...customPageIn(page, i18n.locale)} places={inlinePlaces(i18n.locale, places)} />;
}
