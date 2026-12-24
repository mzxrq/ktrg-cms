import type { Metadata } from "next";
import { GuideView } from "@/components/pages/GuideView";
import { initLingui } from "@/i18n/server";
import { listRoutes, pickText } from "@/lib/content";
import { helpFor } from "@/lib/page-text-server";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: (await helpFor(i18n.locale)).guideTitle };
}

export default async function GuidePage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const i18n = await initLingui();
  const [help, routes, viewer] = await Promise.all([helpFor(i18n.locale), listRoutes(), getViewer(searchParams)]);
  const open = routes.find((r) => r.status === "ready" && r.photoUrl);
  const course = open && { order: open.order, name: pickText(i18n.locale, open.nameJa, open.nameEn)?.text ?? open.nameJa, photoUrl: open.photoUrl ?? null };
  return <GuideView help={help} course={course} signedIn={viewer.signedIn} />;
}
