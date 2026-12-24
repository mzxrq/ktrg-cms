import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { buttonStyle } from "@/components/button";
import { ChevronIcon } from "@/components/icons";
import { KuzuVine, Waves } from "@/components/landing/Decor";
import { WalkSize } from "@/components/RouteStats";
import { RubyParts } from "@/components/Ruby";
import { Zoomable, type ViewerPhoto } from "@/components/Zoomable";
import { initLingui } from "@/i18n/server";
import { fetchPublicSpot } from "@/lib/api-content";
import { listRoutes, type RouteSummary } from "@/lib/content";
import { pickPair, pickText } from "@/lib/pick-text";
import { TRAIL_KM } from "@/lib/rally";
import { parseRuby } from "@/lib/ruby";
import { FIRST_MOUND_ID, STORY_COURSES, STORY_PHOTOS, STORY_SECTIONS, STORY_SOURCE_URL, storyParagraph } from "@/lib/story-text";

const TITLE = { ja: "葛城修験の物語", en: "The Story of Katsuragi Shugen", th: "เรื่องราวของคัตสึรางิชูเก็น" };

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: pickPair(TITLE, i18n.locale) };
}

// Our own telling of the story (lib/story-text.ts): four chapters, each on its own ground with photos of the places it names.
// The words stand still and show at once: no reveal on scroll here (2026-12-24, user approved the drawing).
const GROUNDS = ["story-ground-paper", "story-ground-sea", "story-ground-surface", "story-ground-paper"];
const SEA = 1;

/** A heading breaks after its 、 and not inside a phrase. */
const phrases = (heading: string) =>
  heading.includes("、")
    ? heading.split(/(?<=、)/).map((part) => (
        <span key={part} className="inline-block">
          {part}
        </span>
      ))
    : heading;

function StoryPhoto({ photos, index }: { photos: ViewerPhoto[]; index: number }) {
  const photo = photos[index]!;
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative aspect-[3/2] overflow-hidden bg-surface @4xl:aspect-[4/3] @4xl:rounded-lg">
        <Zoomable photos={photos} index={index}>
          <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1280px) 28rem, 100vw" className="object-cover" />
        </Zoomable>
      </div>
      {/* Who took it is in the large view only (user, 2026-12-24). */}
      <figcaption className="px-4 text-base opacity-80 @4xl:px-0">{photo.caption}</figcaption>
    </figure>
  );
}

/** While the first mound is closed: the story tells how to walk there, so the closure stands right under those words. */
async function FirstMoundClosed({ locale }: { locale: string }) {
  const mound = await fetchPublicSpot(FIRST_MOUND_ID);
  if (mound?.status !== "closed") return null;
  const note = pickText(locale, mound.statusNoteJa, mound.statusNoteEn);
  const from = mound.detached && mound.stampFrom ? pickText(locale, mound.stampFrom.nameJa, mound.stampFrom.nameEn) : null;
  return <ClosedCard note={note} from={from?.text ?? null} />;
}

function ClosedCard({ note, from }: { note: ReturnType<typeof pickText>; from: string | null }) {
  return (
    <aside className="flex flex-col gap-1.5 rounded-lg bg-paper px-4 pb-2 pt-4 text-ink">
      <p className="text-xl font-bold leading-snug text-accent">
        <Trans>葛城第1経塚は現在閉鎖中です</Trans>
      </p>
      {note ? (
        <p lang={note.lang} className="text-lg leading-8">
          {note.text}
        </p>
      ) : null}
      {from ? (
        <p className="text-lg leading-8">
          <Trans>{from}から遥拝できます。</Trans>
        </p>
      ) : null}
      <Link href={`/spots/${FIRST_MOUND_ID}`} className="tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4">
        <Trans>葛城第1経塚を見る</Trans>
        <ChevronIcon />
      </Link>
    </aside>
  );
}

function CourseRow({ course, locale }: { course: RouteSummary; locale: string }) {
  const name = pickText(locale, course.nameJa, course.nameEn);
  return (
    <Link href={`/routes/${course.id}`} className="flex min-h-18 items-center justify-between gap-3 border-y border-current py-2.5 text-inherit no-underline [&>svg]:shrink-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex flex-wrap text-lg [&>p]:mt-0 [&>p]:text-lg [&>p]:font-normal">
          <Trans>コース{course.order}</Trans>
          {course.distanceKm !== null ? "・" : null}
          <WalkSize route={{ ...course, elevationGainM: null }} />
        </div>
        <strong lang={name?.lang} className="text-xl leading-snug">
          {name?.text ?? course.nameJa}
        </strong>
      </div>
      <ChevronIcon />
    </Link>
  );
}

function Contents({ headings }: { headings: string[] }) {
  const { t } = useLingui();
  return (
    <nav aria-label={t`目次`}>
      <ul className="divide-y divide-line/60 border-y border-line/60">
        {headings.map((heading, i) => (
          <li key={heading}>
            <a href={`#chapter-${i}`} className="flex min-h-14 items-center justify-between gap-3 py-2 text-lg font-bold leading-snug text-ink no-underline">
              {heading}
              <span className="shrink-0 rotate-90">
                <ChevronIcon />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default async function StoryPage() {
  const i18n = await initLingui();
  const locale = i18n.locale;
  const routes = await listRoutes();
  const photos: ViewerPhoto[] = STORY_PHOTOS.map((p) => ({ src: p.src, alt: pickPair(p.caption, locale), caption: pickPair(p.caption, locale), credit: p.credit }));
  const inner = "mx-auto w-full max-w-6xl";
  return (
    <div className="@container">
      <div className="@[42rem]:mx-[calc((100%-100vw+var(--rail))/2)]">
        {/* data-landing-top: the layout drops its desktop top padding, so the coloured header starts at the top edge (2026-12-04). */}
        {/* -mt-3: on a phone the bar leaves a 12 px strip of page colour under it; the ground now starts right at the bar. */}
        <header data-landing-top="" className="story-ground-surface -mt-3 px-4 pb-8 md:mt-0 @4xl:px-14 @4xl:py-10">
          <div className={`${inner} @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] @4xl:items-center @4xl:gap-16`}>
            <div className="relative isolate -mx-4 flex flex-col gap-4 overflow-hidden px-4 pb-4 pt-9 @4xl:mx-0 @4xl:min-h-64 @4xl:justify-center @4xl:p-0">
              {/* The longer titles of the other languages would run into it on a phone. */}
              <div className={locale === "ja" ? "" : "hidden @4xl:block"}>
                <KuzuVine />
              </div>
              <BackLink href="/">
                <Trans>ホーム</Trans>
              </BackLink>
              <h1 className="font-serif text-3xl font-bold leading-snug text-accent @4xl:text-5xl">{pickPair(TITLE, locale)}</h1>
              <p className="max-w-[32em] text-lg leading-8">{locale !== "ja" ? "Tracing the history and living culture of Katsuragi Shugen, from its origins to today." : "海から山へ続く、葛城修験の物語。"}</p>
            </div>
            <Contents headings={STORY_SECTIONS.map((s) => pickPair(s.heading, locale))} />
          </div>
        </header>

        {STORY_SECTIONS.map((section, i) => {
          const [first, ...more] = STORY_PHOTOS.flatMap((p, n) => (p.chapter === i ? [n] : []));
          const course = routes.find((r) => r.order === STORY_COURSES[i] && r.status === "ready");
          const photoLeft = i % 2 === 1;
          return (
            <section key={section.heading.ja} id={`chapter-${i}`} aria-labelledby={`story-${i}`} className={`${GROUNDS[i]} relative isolate overflow-hidden pb-11 [--waves:45%] @4xl:px-14 @4xl:py-16`}>
              {i === SEA ? <Waves id="seigaiha-story" /> : null}
              {/* On a phone: photo, words, second photo. With room: words and photos side by side, the photos changing sides. */}
              <div className={`${inner} flex flex-col gap-6 @4xl:grid @4xl:grid-rows-[auto_1fr] @4xl:gap-x-16 @4xl:gap-y-8 ${photoLeft ? "@4xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "@4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"}`}>
                <div className={photoLeft ? "@4xl:col-start-1" : "@4xl:col-start-2"}>
                  <StoryPhoto photos={photos} index={first!} />
                </div>
                <div className={`flex flex-col gap-5 px-4 @4xl:row-span-2 @4xl:row-start-1 @4xl:px-0 tall:@4xl:flex-row-reverse tall:@4xl:justify-end tall:@4xl:gap-10 ${photoLeft ? "@4xl:col-start-2" : "@4xl:col-start-1"}`}>
                  <h2 id={`story-${i}`} className={`font-serif text-3xl font-bold leading-snug @4xl:text-4xl tall:@4xl:max-h-[32rem] tall:@4xl:shrink-0 tall:@4xl:[writing-mode:vertical-rl] ${i === SEA ? "text-inherit" : "text-accent"}`}>
                    {phrases(pickPair(section.heading, locale))}
                  </h2>
                  <div className="flex min-w-0 max-w-[40em] flex-1 flex-col gap-5">
                    {section.paragraphs.map((p) => {
                      const text = storyParagraph(p, locale, TRAIL_KM);
                      return (
                        // A reading is written after its word ("役行者{えんのぎょうじゃ}") and always shown over it, as the brackets were.
                        <p key={p.ja} className="text-lg leading-9">
                          <RubyParts parts={parseRuby(text) ?? [{ text, reading: null }]} />
                        </p>
                      );
                    })}
                    {i === SEA ? <FirstMoundClosed locale={locale} /> : null}
                    {course ? <CourseRow course={course} locale={locale} /> : null}
                  </div>
                </div>
                {more.map((n) => (
                  <div key={n} className={photoLeft ? "@4xl:col-start-1" : "@4xl:col-start-2"}>
                    <StoryPhoto photos={photos} index={n} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* The story ends on the team's mountains (as the landing's start chapter does), the way onward standing above them. */}
        <div className="story-ground-paper relative isolate overflow-hidden px-4 pb-[clamp(9rem,34vw,20rem)] @4xl:px-14">
          <span aria-hidden="true" className="outro-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[clamp(7rem,30vw,18rem)]" />
          <div className={`${inner} flex flex-col gap-5 @4xl:flex-row-reverse @4xl:items-center @4xl:justify-between @4xl:gap-10`}>
            <Link href="/routes" className={buttonStyle("primary", "lg", "flex w-full @4xl:w-80")}>
              <Trans>コース一覧を見る</Trans>
            </Link>
            <p className="text-base text-muted">
              {locale !== "ja" ? "Based on information from the Katsuragi Shugen Japan Heritage site. " : "本ページの内容は、日本遺産・葛城修験の公式サイトを参考に作成しています。"}
              <a href={STORY_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="tap-target inline-flex items-center font-bold text-ink underline underline-offset-4">
                {locale !== "ja" ? "Visit official site" : "公式サイトへ"}
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
