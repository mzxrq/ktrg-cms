import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { IntroVideo } from "@/components/IntroVideo";
import { LocaleSwitcher } from "@/components/LocaleSwitcher";
import { Notice } from "@/components/Notice";
import { CoverWatch } from "@/components/CoverWatch";
import { LandingHero } from "@/components/landing/LandingHero";
import { ScrollProgress } from "@/components/landing/ScrollProgress";
import { LandingMap } from "@/components/landing/LandingMap";
import { CourseCards, type CourseStarts } from "@/components/landing/CourseCards";
import { CourseMapSection } from "@/components/landing/CourseMapSection";
import type { MapSettings } from "@/lib/map-settings";
import { Journey } from "@/components/landing/Journey";
import { ScrollCue } from "@/components/landing/ScrollCue";
import { Chapter, type Ground } from "@/components/landing/Chapter";
import { StoryMotion } from "@/components/landing/StoryMotion";
import { EnNoGyoja, SeamFade, StaffAndWaves, SutraScroll } from "@/components/landing/Decor";
import { BackToTop } from "@/components/BackToTop";
import { BlogCard } from "@/components/landing/BlogCard";
import { TrailNotices } from "@/components/landing/TrailNotices";
import { PlacePhotos } from "@/components/landing/PlacePhotos";
import { WalkSteps } from "@/components/landing/WalkSteps";
import { useHomeWords } from "@/components/landing/useHomeWords";
import type { BannerSlide } from "@/lib/banners";
import type { RouteSummary, SpotListItem } from "@/lib/content";
import type { HomeText } from "@/lib/home-text";
import { HOME_NOTICES } from "@/lib/notice-link";
import type { TrailNotice } from "@/lib/notices";
import type { BlogPost } from "@/lib/posts";
import { TOTAL_MOUNDS, TOTAL_ROUTES, TRAIL_KM } from "@/lib/rally";
import type { EmbedVideo } from "@/lib/video";
import { buttonStyle } from "@/components/button";
import { HomeBlock } from "@/components/landing/HomeBlocks";
import { defaultSections, type HomeSection } from "@/lib/home-layout";
import type { PostLink } from "@/lib/post-link";

/** The Katsuragi Shugen story on the Agency for Cultural Affairs' Japan Heritage portal (checked 2026-12-04; only the Japanese page could be checked). */
const JAPAN_HERITAGE_URL = "https://japan-heritage.bunka.go.jp/ja/stories/story099/";

// The Japan Heritage council's site: its photos and a few links are used here with their permission (decisions log 2026-11-02).
const OFFICIAL = "https://katsuragisyugen-nihonisan.com";

/**
 * The home page, courses first (2026-12-23). From the top: the banner photos with the logo and the line (or, for a returning
 * visitor, `hero` and `top`: where to go on), the courses with their photos, a switch to the map of every course,
 * the trail notices, how a visit goes, a short word on what Katsuragi Shugen is, the intro video, a few links to the council's
 * own pages, the tourism cards (only when an admin turned them on), and what to know before leaving.
 *
 * No invented facts: the numbers come from `lib/rally` and the course names from the course list. The story's words
 * are ours; the council's photos are used with their permission and credited at the end.
 */
export function Landing({
  locale,
  routes,
  notices,
  introVideo,
  slides,
  posts,
  showTourism,
  starts,
  hooks,
  places = [],
  hero,
  top,
  nextId,
  newcomer = false,
  text,
  chapterPhotos,
  mapLook,
  sections,
  links = [],
  flow = false,
  still = false,
}: {
  locale: string;
  routes: RouteSummary[];
  notices: TrailNotice[];
  introVideo: EmbedVideo | null;
  slides: BannerSlide[];
  posts: BlogPost[];
  /** The tourism cards are shown only when an admin switched them on (管理 > ページ > ホーム). */
  showTourism: boolean;
  /** Where each course begins, for its card. */
  starts?: CourseStarts;
  /** One sentence on each course, by its id, for its card. */
  hooks?: Record<string, string | null>;
  /** The places whose photos a first-time visitor sees under the opening words. */
  places?: SpotListItem[];
  /** For a returning visitor: their next place in place of the banner photos (left out: the photos). */
  hero?: ReactNode;
  /** The course that hero is about, so the other courses' cards leave it out. */
  nextId?: string;
  /** A returning visitor with no stamp yet: how a visit goes is shown before the courses. */
  newcomer?: boolean;
  /** For a signed-in visitor: shown under the hero. */
  top?: ReactNode;
  /** What an editor wrote in place of the app's words. */
  text?: HomeText;
  /** The editor's own photos for the desktop picture panel (ridge, rally); null where none is set. */
  chapterPhotos?: (string | null)[];
  /** The map look an admin chose (管理 > 地図の見た目), so the home map matches the map page. */
  mapLook?: MapSettings;
  /** The sections to show, in order, for this visitor (lib/home-layout.ts `sectionsFor`); left out: the page's own order. */
  sections?: HomeSection[];
  /** The published posts and pages an admin may have chosen for an added section. */
  links?: PostLink[];
  /** The journey scrolls with the page instead of being pinned (the default; an admin can switch back in 詳細設定). */
  flow?: boolean;
  /** The admin's preview: every chapter shown at once, no motion and no scroll line (it scrolls in a box, not the window). */
  still?: boolean;
}) {
  const { t } = useLingui();
  const w = useHomeWords(text);
  // Grounds for the chapters after the first ones: surface, paper, surface ... in page order. The journey ends on a surface
  // ground, so the first-time story starts on paper.
  let turn = top ? 0 : 1;
  // The grounds drawn so far, so the Start chapter can fade in from it (SeamFade).
  const drawn: Ground[] = [];
  const ground = (): Ground => {
    const g: Ground = turn++ % 2 === 0 ? "story-ground-surface" : "story-ground-paper";
    drawn.push(g);
    return g;
  };

  const audience = top ? "member" : "first";
  const shown = (sections ?? defaultSections(audience)).filter((x) => !x.hidden);

  // 7: the start. It reads the ground above it before taking its own (the order of the calls is the page's order).
  const startChapter = () => {
    const startFrom = drawn[drawn.length - 1] ?? null;
    const startGround = ground();
    return (
      <div data-story-end>
              <Chapter
                ground={startGround}
                heading={w.startHeading}
                id="start-title"
                horizontal
                decoration={
                  <>
                    <SeamFade from={startFrom} to={startGround} />
                    <span aria-hidden="true" className="outro-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[clamp(7rem,30vw,20rem)]" />
                  </>
                }
              >
                <div className="flex flex-col gap-3 @[34rem]:flex-row @[34rem]:flex-wrap @[34rem]:items-center">
                  <Link href="/register" className={buttonStyle("primary", "lg", "flex")}>
                    <Trans>新規登録</Trans>
                  </Link>
                  <Link href="/routes" className={buttonStyle("secondary", "lg", "flex")}>
                    <Trans>コースを探す</Trans>
                  </Link>
                  <Link href="/rallies" className={buttonStyle("secondary", "lg", "flex")}>
                    <Trans>スタンプラリーを見る</Trans>
                  </Link>
                </div>
                <p className="text-lg">
                  <Trans>登録済みの方は</Trans>{" "}
                  <Link href="/login" className="tap-target inline-flex items-center font-bold underline underline-offset-4">
                    <Trans>ログイン</Trans>
                  </Link>
                </p>
              </Chapter>
            </div>
    );
  };

  // The notices, right after the story (a first-time visitor's page): safety first, in a panel of its own ground.
  const noticesChapter = () =>
    notices.length > 0 ? (
      <div data-ground className={`${ground()} flex flex-col py-12`}>
        <div className="mx-auto w-full max-w-5xl @[42rem]:px-6">
          <TrailNotices notices={notices} locale={locale} limit={HOME_NOTICES} />
        </div>
      </div>
    ) : null;
  // The blog right after the Start chapter, where the team's mountains end. The mountains fade into the Start chapter's
  // ground, so this block keeps that same ground (no panel of its own) and, at its end, fades into the ground of the next chapter.
  const blogUnderMountains = () => {
    const base: Ground = drawn[drawn.length - 1] ?? "story-ground-paper";
    const next = shown.at(-1)?.id === "blog" || base === "story-ground-surface" ? "paper" : "surface"; // the page's own paper at the end, else the chapter after (they alternate)
    return (
      <div data-ground className={`${base} relative isolate flex flex-col gap-10 pb-28`}>
        <BlogCard posts={posts} locale={locale} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-28" style={{ background: `linear-gradient(to bottom, transparent, var(--color-${next}))` }} />
      </div>
    );
  };
  // The courses as cards, with a switch to the map of every course (the GSI map for now; it may become a drawing later).
  const others = nextId !== undefined && routes.some((r) => r.status === "ready" && r.id !== nextId);
  const coursesAndMap = (seam: boolean) => {
    const g = ground();
    return (
      <CourseMapSection
        ground={g}
        labels={{ courses: others ? t`ほかのコース` : w.routesHeading, map: w.mapHeading }}
        line={<CourseCards routes={routes} starts={starts} hooks={hooks} skip={others ? nextId : undefined} locale={locale} />}
        map={<LandingMap routes={routes} look={mapLook} />}
        decoration={seam ? <SeamFade from={drawn[drawn.length - 2] ?? null} to={g} /> : null}
      />
    );
  };
  // The intro film, when one is set. The ground comes from the caller (it alternates on the signed-in page).
  const videoChapter = (g: Ground) =>
    introVideo ? (
      <Chapter horizontal={flow} ground={g} heading={w.videoHeading} id="video-title" roomy>
        <div>
          <IntroVideo video={introVideo} title={locale === "ja" ? "葛城修験の紹介動画" : "Katsuragi Shugen introduction video"} />
          <p className="mt-2 text-base text-muted">
            <Trans>日本遺産「葛城修験」PR動画（180秒）</Trans>
          </p>
        </div>
      </Chapter>
    ) : null;
  // What closes the page for everyone: links to the council's pages, the tourism cards (when on) and what to know before leaving.
  const officialChapter = () => (
      <Chapter horizontal={flow} ground={ground()} heading={w.officialHeading} id="official-title">
        <ul className="flex flex-col gap-3">
          {[
            { path: "/story/", label: <Trans>日本遺産 葛城修験ストーリー</Trans> },
            { path: "/about/", label: <Trans>葛城修験の基礎知識</Trans> },
            { path: "/cultural_property/", label: <Trans>構成文化財</Trans> },
          ].map((link) => (
            <li key={link.path}>
              <a href={`${OFFICIAL}${link.path}`} target="_blank" rel="noopener noreferrer" className="tap-target inline-flex items-center text-xl font-bold underline underline-offset-4">
                {link.label}
                <span className="sr-only">
                  <Trans>（公式サイト、新しいタブで開きます）</Trans>
                </span>
              </a>
            </li>
          ))}
          {/* The national Japan Heritage portal. */}
          <li>
            <a href={JAPAN_HERITAGE_URL} target="_blank" rel="noopener noreferrer" className="tap-target inline-flex items-center text-xl font-bold underline underline-offset-4">
              <Trans>日本遺産</Trans>
              <span className="sr-only">
                <Trans>（外部サイトを新しいタブで開きます）</Trans>
              </span>
            </a>
          </li>
        </ul>
      </Chapter>
  );
  const tourismChapter = () =>
    showTourism ? (
        <Chapter horizontal={flow} ground={ground()} heading={w.tourismHeading} id="tourism-title">
          <ul className="grid grid-cols-2 gap-3 @[34rem]:grid-cols-3">
            {[
              { cat: "cat01", img: "/home/tourism_1.jpg", label: <Trans>観光</Trans> },
              { cat: "cat02", img: "/home/tourism_2.jpg", label: <Trans>グルメ</Trans> },
              { cat: "cat03", img: "/home/tourism_3.jpg", label: <Trans>お土産</Trans> },
              { cat: "cat04", img: "/home/tourism_4.jpg", label: <Trans>体験</Trans> },
              { cat: "cat05", img: "/home/tourism_5.jpg", label: <Trans>宿泊</Trans> },
            ].map((c) => (
              <li key={c.cat}>
                <a href={`${OFFICIAL}/tourism/${c.cat}/`} target="_blank" rel="noopener noreferrer" className="tap-target relative block aspect-[4/3] overflow-hidden rounded-lg">
                  <Image src={c.img} alt="" fill sizes="(min-width: 768px) 20vw, 50vw" className="object-cover" />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 px-3 pb-2 font-serif text-2xl font-bold text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.7)]">{c.label}</span>
                  <span className="sr-only">
                    <Trans>（公式サイト、新しいタブで開きます）</Trans>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Chapter>
    ) : null;
  const beforeChapter = () => (
      <Chapter horizontal={flow} ground={ground()} heading={w.beforeHeading} id="before-title">
        <ul className="flex flex-col gap-3 text-lg leading-8">
          {[w.before1, w.before2, w.before3].map((line) => (
            <li key={line} className="flex gap-3">
              <span aria-hidden="true" className="mt-3 size-2 shrink-0 rounded-full bg-brand" />
              {line}
            </li>
          ))}
        </ul>
        <Notice>{w.beforeNotice}</Notice>
      </Chapter>
  );

  // The signed-in page's first chapter: the walker's progress, with the blog under it and the notices beside it.
  const walkSection = () => (
    <section key="walk" data-ground className={`${ground()} @container relative isolate overflow-hidden pb-16 pt-6 @[42rem]:py-20`}>
      <SutraScroll />
      {top}
      {/* The blog right under the walk and the notices beside it (2026-12-04, user), not further down the page. */}
      {posts.length > 0 ? (
        <div className="mt-12">
          <BlogCard posts={posts} locale={locale} />
        </div>
      ) : null}
    </section>
  );
  // What it is, in a few words, on the dark ground as in the story (the signed-in page).
  const storyChapter = () => (
    <Chapter
      ground="story-ground-inverse"
      heading={w.storyHeading}
      id="story-title"
      decoration={
        <>
          <SeamFade from="story-ground-paper" to="story-ground-inverse" />
          <StaffAndWaves />
        </>
      }
    >
      {/* Our own wording of well-known facts. */}
      <p className="text-lg leading-9">{w.storyText}</p>
      {/* The same way into /story as the first-time beat (Journey.tsx). */}
      <Link href="/story" className="tap-target inline-flex items-center text-lg font-bold underline underline-offset-4">
        <Trans>ストーリーを読む</Trans>
      </Link>
      <dl>
        <Fact term={<Trans>コース</Trans>} value={<Trans>全{TOTAL_ROUTES}コース</Trans>} />
        <Fact term={<Trans>総距離</Trans>} value={<Trans>約{TRAIL_KM}km</Trans>} />
        <Fact term={<Trans>経塚</Trans>} value={<Trans>{TOTAL_MOUNDS}か所</Trans>} />
      </dl>
      <figure className="flex flex-col gap-2">
        <EnNoGyoja className="h-auto w-full max-w-xs" />
        <figcaption className="text-base opacity-90">{w.storyCaption}</figcaption>
      </figure>
    </Chapter>
  );

  // The page's own sections by id; the order of the calls is the page's order (the grounds alternate by it). Today's order when
  // an admin saved none (lib/home-layout.ts).
  const own: Record<string, () => ReactNode> = {
    notices: noticesChapter,
    courses: () => (
      <>
        {newcomer ? <WalkSteps w={w} ground={ground()} /> : null}
        {coursesAndMap(audience === "member")}
      </>
    ),
    film: () => videoChapter(ground()),
    start: startChapter,
    blog: blogUnderMountains,
    official: officialChapter,
    tourism: tourismChapter,
    before: beforeChapter,
    walk: walkSection,
    story: storyChapter,
  };
  // The older pinned scene (詳細設定) opens with the photos itself, so it stays first whatever the order.
  const ownHero = audience === "member" || flow;
  const inOrder = ownHero ? shown : [...shown.filter((s) => s.id === "journey"), ...shown.filter((s) => s.id !== "journey")];
  // Consecutive sections share one wrapper, as the chapters always did; the journey stands alone, edge to edge like the hero.
  const edge = "@[42rem]:col-span-2 @[42rem]:mx-[calc((100%-100vw+var(--rail))/2)]";
  const groups: { journey: boolean; nodes: ReactNode[] }[] = [];
  for (const s of inOrder) {
    const journey = s.kind === "builtin" && s.id === "journey" && audience === "first";
    const node = journey ? (
      <Journey slides={slides} routes={routes} locale={locale} w={w} chapterPhotos={chapterPhotos} flow={flow} still={still} />
    ) : s.kind === "builtin" ? (
      own[s.id]?.()
    ) : (
      <HomeBlock section={s} ground={ground()} flow={flow} locale={locale} links={links} />
    );
    const last = groups[groups.length - 1];
    if (last && !journey && !last.journey) last.nodes.push(<Fragment key={s.id}>{node}</Fragment>);
    else groups.push({ journey, nodes: [<Fragment key={s.id}>{node}</Fragment>] });
  }

  return (
    // One column on a phone and a tablet; two columns on a desktop. Most sections span both. Sized by the page's own width, not
    // the screen's, so the admin's phone-shaped preview shows the phone layout on a desktop.
    // data-landing-top: the public layout drops its top padding for this page, so the photo starts at the top edge.
    <StoryMotion className="@container" still={still}>
    {/* The photo runs behind the status bar; the strip comes back once it has left (CoverWatch). The line shows how far the story goes. */}
    <CoverWatch />
    {top || still ? null : <ScrollProgress />}
    {still ? null : <ScrollCue />}
    <div data-landing-top="" className="grid grid-cols-1 gap-10 @[42rem]:grid-cols-2 @[42rem]:gap-x-8">
      {/* The photos and line, then a few lines on why to come, photos of places, and the courses; a returning visitor sees their next place. */}
      {ownHero ? (
        <div className={`${edge} -mb-10`}>
          {hero ?? <LandingHero slides={slides} locale={locale} line={w.heroLine} bare={audience === "member"} />}
          {audience === "first" ? (
            <Chapter ground="story-ground-surface" heading={<span className="whitespace-pre-line">{w.leadHeading}</span>} id="lead-title" wide={<PlacePhotos places={places} locale={locale} />}>
              <p className="whitespace-pre-line text-xl leading-loose">{w.leadText}</p>
              <Link href="/story" className="tap-target inline-flex items-center text-lg font-bold underline underline-offset-4">
                <Trans>ストーリーを読む</Trans>
              </Link>
            </Chapter>
          ) : null}
        </div>
      ) : null}

      {/* Everything below as chapters edge to edge: each its own ground (docs/design-language.md), in the order of the list
          (the page's own order until an admin saves one; docs/landing-story-design.md for the first-time story). Notices and
          the blog keep their own panels inside: safety first. */}
      {groups.map((g, i) => (
        <div key={i} className={edge}>
          {g.nodes}
        </div>
      ))}

      <footer className="flex flex-col gap-4 border-t-2 border-line px-4 pb-6 pt-6 @[42rem]:col-span-2">
        <p className="text-base text-muted">
          <Trans>写真と文章の一部は、</Trans>
          <a href={OFFICIAL} target="_blank" rel="noopener noreferrer" className="font-bold underline">
            <Trans>葛城修験日本遺産活用推進協議会の公式サイト</Trans>
          </a>
          <Trans>より引用しています。</Trans>
        </p>
        <div className="menu-locale">
          <LocaleSwitcher />
        </div>
        <BackToTop />
      </footer>
    </div>
    </StoryMotion>
  );
}

function Fact({ term, value }: { term: ReactNode; value: ReactNode }) {
  return (
    // On the dark band: the words take the band's own colour (muted and accent red would not read there).
    <div className="flex items-baseline justify-between gap-4 border-t border-current/30 py-3">
      <dt className="text-lg opacity-90">{term}</dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
