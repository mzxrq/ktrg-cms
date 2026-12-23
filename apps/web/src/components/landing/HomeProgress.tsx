import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/icons";
import { useAboutTime } from "@/components/JourneyFacts";
import { CourseTrail } from "@/components/landing/CourseTrail";
import { DOWN_THE_PHOTO, HERO_HEIGHT, heroButton, HeroLanguage } from "@/components/landing/LandingHero";
import { PlacePhotos } from "@/components/landing/PlacePhotos";
import { Localized } from "@/components/Localized";
import { CreditBadge } from "@/components/PhotoCredit";
import { stopName } from "@/components/RouteJourney";
import { WalkSize } from "@/components/RouteStats";
import { Seal } from "@/components/Seal";
import { pickText, type RouteDetail, type RouteSummary, type SpotListItem } from "@/lib/content";
import { shownMinutes } from "@/lib/course-legs";
import type { courseAhead, NextStop } from "@/lib/home-next";
import { courseHook, firstSentence } from "@/lib/home-places";
import { focusStyle } from "@/lib/photo-focus";
import type { TrailStop } from "@/lib/route-stops";
import { offersNoStamp } from "@/lib/spot-status";

const link = "tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4";

/** A name this short runs down the photo, as the line does on a first visit; a longer one would leave it. */
const VERTICAL_NAME = 9;

/**
 * The top of a returning visitor's home, as large as a first visit's (LandingHero.tsx): a photo of where they go next, one
 * sentence on it, and the way on. The place on a course under way, else the course to start with.
 */
export function NextHero({ route, start, next, first, locale }: { route: RouteDetail; /** Where the course begins. */ start?: TrailStop; /** No stamp anywhere yet. */ first: boolean; next: NextStop | null; locale: string }) {
  const { i18n } = useLingui();
  const about = useAboutTime();
  const spot = next?.spot;
  const photo = spot?.photoUrl ? { src: spot.photoUrl, credit: spot.photoCredit } : { src: route.photoUrl ?? "/home/top_slider_img01.jpg", credit: route.photoUrl ? route.photoCredit : null, focus: route.photoFocus };
  const km = next?.walk ? new Intl.NumberFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { maximumFractionDigits: 1 }).format(next.walk.km) : null;
  const name = spot ? pickText(locale, spot.nameJa, spot.nameEn) : pickText(locale, route.nameJa, route.nameEn);
  const why = spot ? firstSentence(spot.descriptionJa, spot.descriptionEn, locale) : courseHook(route, locale);
  const down = (name?.text.length ?? 0) <= VERTICAL_NAME;
  return (
    // data-cover, data-hero-logo: as on the banner photos (LandingHero.tsx).
    <section data-cover data-hero-logo="" aria-labelledby="hero-title" className={`relative overflow-hidden bg-night ${HERO_HEIGHT}`}>
      <Image src={photo.src} alt="" fill priority sizes="100vw" className="object-cover" style={focusStyle(photo.focus)} unoptimized={photo.src.startsWith("https://")} />
      <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/85 via-black/50 to-black/25" />
      <div className={`absolute inset-0 mx-auto flex max-w-6xl flex-col justify-end gap-2 px-6 pb-12 pt-20 text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.8)] @[42rem]:px-12 ${down ? "tall:pr-22 tall:@[42rem]:pr-32" : ""}`}>
        <p className="text-lg font-bold">{spot ? <Trans>次のスポット</Trans> : first ? <Trans>最初のコース</Trans> : <Trans>次のコース</Trans>}</p>
        <h1 id="hero-title" className={`font-serif text-4xl font-bold leading-snug text-white @[42rem]:text-5xl ${down ? DOWN_THE_PHOTO : ""}`}>
          <Localized value={name} tag={false} />
        </h1>
        {why ? <p className="line-clamp-4 max-w-[34em] text-lg leading-relaxed">{why}</p> : null}
        {spot ? (
          next?.walk ? (
            <p className="break-keep text-xl font-bold tabular-nums">
              <Trans>
                前のスポットから{km}km・{about(shownMinutes(next.walk.min))}
              </Trans>
            </p>
          ) : null
        ) : (
          <>
            <WalkSize route={{ ...route, elevationGainM: null }} />
            {start ? (
              <p className="text-lg">
                <Trans>
                  <Localized value={stopName(start, locale)} tag={false} />から出発します。
                </Trans>
              </p>
            ) : null}
          </>
        )}
        <Link href={`/routes/${route.id}`} className={`${heroButton} mt-3 [text-shadow:none]`}>
          {spot ? <Trans>続きのコースを開く</Trans> : <Trans>コースを見る</Trans>}
          <ChevronIcon />
        </Link>
        <Link href={`/routes/${route.id}/access`} className="tap-target inline-flex w-fit items-center gap-1 text-lg font-bold underline underline-offset-4">
          <Trans>行き方を見る</Trans>
          <ChevronIcon />
        </Link>
      </div>
      <CreditBadge credit={photo.credit} />
      <HeroLanguage />
    </section>
  );
}

/** Under that photo: the notices, photos of the places still ahead, the stamps of this course and where it lies among all the courses. */
export function HomeProgress({ locale, route, ahead, routes, stamped, total, aside }: { /** The notices. */ aside?: ReactNode; locale: string; /** The course to go on with; undefined when every course is done or none is open. */ route: RouteDetail | undefined; /** Its stamp places, the next one, and those whose photos to show. */ ahead?: ReturnType<typeof courseAhead> & { places: SpotListItem[] }; routes: RouteSummary[]; stamped: number; total: number }) {
  const { slots = [], next } = ahead ?? {};
  const nextId = next?.spot.id ?? slots.find((s) => s.number !== null && !offersNoStamp(s.spot.status))?.spot.id;
  const left = slots.filter((s) => !s.spot.stamped && !offersNoStamp(s.spot.status)).length;
  const has = slots.filter((s) => s.spot.stamped).length;
  return (
    <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-10 px-5 @[34rem]:px-6">
      {route ? null : (
        <div className="flex min-w-0 flex-col gap-3">
          <h2 className="text-2xl font-bold leading-snug">{stamped === 0 ? <Trans>まだスタンプはありません。</Trans> : stamped >= total ? <Trans>すべてのスタンプを獲得しました！</Trans> : <Trans>公開中のスタンプをすべて獲得しました。</Trans>}</h2>
          {stamped > 0 ? (
            <Link href="/rallies" className={link}>
              <Trans>スタンプラリーを見る</Trans>
              <ChevronIcon />
            </Link>
          ) : null}
        </div>
      )}
      {aside}

      {ahead && ahead.places.length > 0 ? (
        <section aria-labelledby="home-ahead" className="flex flex-col gap-4">
          <h2 id="home-ahead" className="text-2xl font-bold text-accent">
            {next ? <Trans>この先のスポット</Trans> : <Trans>このコースのスポット</Trans>}
          </h2>
          <div className="-mx-3 @[34rem]:-mx-4 @[42rem]:-mx-10">
            <PlacePhotos places={ahead.places} locale={locale} />
          </div>
        </section>
      ) : null}

      {route && slots.length > 0 ? (
        <section aria-labelledby="home-stamps" className="flex flex-col gap-3">
          <h2 id="home-stamps" className="flex items-baseline justify-between gap-3 text-2xl font-bold text-accent">
            <Trans>スタンプ</Trans>
            <span className="text-xl tabular-nums text-ink">
              {has} / {slots.length}
            </span>
          </h2>
          <p className="text-lg">
            <b>
              <Localized value={pickText(locale, route.nameJa, route.nameEn)} />
            </b>
            <br />
            <Trans>このコースで獲得できるスタンプは、あと{left}個です。</Trans>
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
            <Trans>スタンプラリーを見る</Trans>
            <ChevronIcon />
          </Link>
        </section>
      ) : null}

      {stamped > 0 ? <CourseTrail routes={routes} current={next ? route : undefined} /> : null}
    </div>
  );
}
