import type { Metadata } from "next";
import { CheckOfficial } from "@/components/CheckOfficial";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { EmptyState } from "@/components/EmptyState";
import { ClosureCard, NoticeRows } from "@/components/landing/TrailNotices";
import { bookHeading } from "@/components/StampBook";
import { initLingui } from "@/i18n/server";
import { listRoutes } from "@/lib/content";
import { listNotices } from "@/lib/notices";
import { pickText } from "@/lib/pick-text";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`お知らせ`) };
}

// Every notice in force. A closure is always open, in a red frame; the others are rows that fold.
export default async function NoticesPage() {
  const i18n = await initLingui();
  const [notices, routes] = await Promise.all([listNotices(), listRoutes()]);
  const courses = new Map(routes.map((r) => [r.id, { order: r.order, name: pickText(i18n.locale, r.nameJa, r.nameEn)?.text ?? r.nameJa }]));
  const closures = notices.filter((n) => n.closure);
  const others = notices.filter((n) => !n.closure);
  return (
    <div className="flex flex-col gap-8 px-4 pt-2 wide:pt-0 xl:grid xl:grid-cols-[minmax(0,18.75rem)_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:gap-x-16 xl:gap-y-4">
      <div className="flex flex-col gap-3">
        <BackLink href="/">
          <Trans>ホーム</Trans>
        </BackLink>
        <h1 className="font-serif text-3xl font-bold text-accent leading-snug">
          <Trans>お知らせ</Trans>
        </h1>
        <p className="text-lg leading-8">
          <CheckOfficial />
        </p>
      </div>

      <div className="flex min-w-0 max-w-3xl flex-col gap-10 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:pt-1.5">
        {notices.length === 0 ? (
          <div className="-mx-4">
            <EmptyState title={<Trans>現在、お知らせはありません。</Trans>}>
              <Trans>通行止めなどの情報がある場合は、ここに表示されます。</Trans>
            </EmptyState>
          </div>
        ) : null}
        {closures.length > 0 ? (
          <div className="flex flex-col gap-6">
            {closures.map((n) => (
              <ClosureCard key={n.id} notice={n} locale={i18n.locale} courses={courses} />
            ))}
          </div>
        ) : null}
        {others.length > 0 ? (
          <section className="flex flex-col gap-3.5">
            {closures.length > 0 ? (
              <h2 className={bookHeading}>
                <Trans>その他のお知らせ</Trans>
              </h2>
            ) : null}
            <div className="border-y border-line/60">
              <NoticeRows notices={others} locale={i18n.locale} courses={courses} />
            </div>
          </section>
        ) : null}
      </div>

      <a href={`/notices/feed.xml${i18n.locale === "en" ? "?lang=en" : ""}`} className="tap-target inline-flex w-fit items-center self-start text-lg font-bold text-accent underline underline-offset-4">
        <Trans>お知らせをフィードで受け取る</Trans>
      </a>
    </div>
  );
}
