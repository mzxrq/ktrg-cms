import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { ButtonLink } from "@/components/ButtonLink";
import { ChevronIcon } from "@/components/icons";
import { useAboutTime } from "@/components/JourneyFacts";
import { CourseTrail } from "@/components/landing/CourseTrail";
import { HeroLanguage } from "@/components/landing/LandingHero";
import { Localized } from "@/components/Localized";
import { CreditBadge } from "@/components/PhotoCredit";
import { stopName } from "@/components/RouteJourney";
import { WalkSize } from "@/components/RouteStats";
import { Seal } from "@/components/Seal";
import { pickText, type RouteDetail, type RouteSummary } from "@/lib/content";
import { shownMinutes } from "@/lib/course-legs";
import type { courseAhead, NextStop } from "@/lib/home-next";
import { focusStyle } from "@/lib/photo-focus";
import { offersNoStamp } from "@/lib/spot-status";

const link = "tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4";

/** The top of a returning visitor's home: a photo of where they go next, the place on a course under way, else the course to start with. */
export function NextHero({ route, next, first, locale }: { route: RouteDetail; /** No stamp anywhere yet. */ first: boolean; next: NextStop | null; locale: string }) {
  const { i18n } = useLingui();
  const about = useAboutTime();
  const spot = next?.spot;
  const photo = spot?.photoUrl ? { src: spot.photoUrl, credit: spot.photoCredit } : { src: route.photoUrl ?? "/home/top_slider_img01.jpg", credit: route.photoUrl ? route.photoCredit : null, focus: route.photoFocus };
  const km = next?.walk ? new Intl.NumberFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { maximumFractionDigits: 1 }).format(next.walk.km) : null;
  return (
    // data-cover, data-hero-logo: as on the banner photos (LandingHero.tsx).
    <section data-cover data-hero-logo="" aria-labelledby="hero-title" className="relative h-88 overflow-hidden bg-night @[42rem]:h-[27rem]">
      <Image src={photo.src} alt="" fill priority sizes="100vw" className="object-cover" style={focusStyle(photo.focus)} unoptimized={photo.src.startsWith("https://")} />
      <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/80 to-black/25" />
      <div className="absolute inset-x-0 bottom-10 mx-auto w-full max-w-5xl px-5 text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.8)] @[34rem]:px-6">
        <p className="text-lg font-bold">{spot ? <Trans>次のスポット</Trans> : first ? <Trans>最初のコース</Trans> : <Trans>次のコース</Trans>}</p>
        <h1 id="hero-title" className="text-3xl font-bold leading-snug text-white @[42rem]:text-5xl">
          <Localized value={spot ? pickText(locale, spot.nameJa, spot.nameEn) : pickText(locale, route.nameJa, route.nameEn)} tag={false} />
        </h1>
        {spot ? (
          next?.walk ? (
            <p className="mt-1 text-xl font-bold tabular-nums">
              <Trans>
                前のスポットから{km}km・{about(shownMinutes(next.walk.min))}
              </Trans>
            </p>
          ) : null
        ) : (
          <div className="[&>p]:mt-1">
            <WalkSize route={{ ...route, elevationGainM: null }} />
          </div>
        )}
      </div>
      <CreditBadge credit={photo.credit} />
      <HeroLanguage />
    </section>
  );
}

/** Under that photo: the way on, the notices, the stamps of this course and where it lies among all the courses. */
export function HomeProgress({ locale, route, ahead, routes, stamped, total, aside }: { /** The notices. */ aside?: ReactNode; locale: string; /** The course to go on with; undefined when every course is done or none is open. */ route: RouteDetail | undefined; /** Its start, stamp places and next place. */ ahead?: ReturnType<typeof courseAhead>; routes: RouteSummary[]; stamped: number; total: number }) {
  const { start, slots = [], next } = ahead ?? {};
  const nextId = next?.spot.id ?? slots.find((s) => s.number !== null && !offersNoStamp(s.spot.status))?.spot.id;
  const has = slots.filter((s) => s.spot.stamped).length;
  return (
    <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-10 px-5 @[34rem]:px-6">
      <div className="flex flex-col gap-6 @3xl:grid @3xl:grid-cols-[1fr_24rem] @3xl:items-start @3xl:gap-12">
        {route ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="text-lg leading-8">
              {next ? (
                <b>
                  <Localized value={pickText(locale, route.nameJa, route.nameEn)} />
                </b>
              ) : start ? (
                <Trans>
                  <Localized value={stopName(start, locale)} tag={false} />から出発します。
                </Trans>
              ) : null}
            </p>
            <ButtonLink href={`/routes/${route.id}`}>{next ? <Trans>続きのコースを開く</Trans> : <Trans>コースを見る</Trans>}</ButtonLink>
            <Link href={`/routes/${route.id}/access`} className={link}>
              <Trans>行き方を見る</Trans>
              <ChevronIcon />
            </Link>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            <h2 className="text-2xl font-bold leading-snug">{stamped === 0 ? <Trans>まだスタンプはありません。</Trans> : stamped >= total ? <Trans>すべてのスタンプを獲得しました！</Trans> : <Trans>現在獲得できるスタンプは、すべて獲得しました。</Trans>}</h2>
            {stamped > 0 ? (
              <Link href="/rallies" className={link}>
                <Trans>スタンプ帳を見る</Trans>
                <ChevronIcon />
              </Link>
            ) : null}
          </div>
        )}
        {aside ? <div className="min-w-0">{aside}</div> : null}
      </div>

      {route && slots.length > 0 ? (
        <section aria-labelledby="home-stamps" className="flex flex-col gap-3">
          <h2 id="home-stamps" className="flex items-baseline justify-between gap-3 text-2xl font-bold text-accent">
            <Trans>スタンプ</Trans>
            <span className="text-xl tabular-nums text-ink">
              {has} / {slots.length}
            </span>
          </h2>
          <p className="text-lg">
            <Localized value={pickText(locale, route.nameJa, route.nameEn)} />
          </p>
          <ol aria-hidden="true" className="grid grid-cols-6 gap-x-2 gap-y-3 @[34rem]:grid-cols-12">
            {slots.map(({ spot: s, number }) => (
              <li key={s.id} className="flex flex-col items-center text-base font-bold tabular-nums">
                <Seal state={s.stamped ? "stamped" : s.id === nextId ? "next" : "empty"} number={number ?? undefined} className="aspect-square w-full" />
                {s.id === nextId ? (
                  <span className="text-accent">
                    <Trans>次</Trans>
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
          <Link href="/rallies" className={link}>
            <Trans>スタンプ帳を見る</Trans>
            <ChevronIcon />
          </Link>
        </section>
      ) : null}

      {stamped > 0 ? <CourseTrail routes={routes} current={next ? route : undefined} /> : null}
    </div>
  );
}
