import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { ChevronIcon } from "@/components/icons";
import { initLingui } from "@/i18n/server";
import { Stars } from "@/components/Stars";
import { bookHeading } from "@/components/StampBook";
import {
  PHYSICAL_LEVEL_UPPER_BOUNDS,
  STAR_COUNT,
  TECHNICAL_LEVELS,
  technicalStars,
} from "@/lib/grading";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return {
    title:
      i18n.locale === "ja"
        ? "体力の目安と道のけわしさについて"
        : "About the effort and trail difficulty ratings",
  };
}

// How the two levels on a route are worked out. Written in our own words; the idea follows the mountain grading used in Nagano
// Prefecture (信州 山のグレーディング). The numbers are a guide: the person who edits the route chooses the saved level.
export default async function GradingPage() {
  const i18n = await initLingui();
  const ja = i18n.locale === "ja";
  const technical: Record<(typeof TECHNICAL_LEVELS)[number], string> = ja
    ? {
        A: "整備された道で、迷いにくく、転んでも大きな事故になりにくい。",
        B: "急な登り下りや、道がわかりにくい所があり、転倒で転落・滑落につながる場所がある。",
        C: "ハシゴや鎖場などがあり、転落・滑落の危険がある所がある。転滑落の危険や、案内表示が不十分な箇所がある。",
        D: "岩場やガレ場、ハシゴ、鎖場、手を使う急な登り下りがある。人工的補助は限定的で、転滑落の危険個所が多い。",
        E: "厳しい岩場や藪こぎが続き、緊張を強いられる。地図読み能力、ルートを自分で見つける技術と高度な判断力が必要。",
      }
    : {
        A: "Well-maintained trails that are easy to follow, where a fall is unlikely to cause serious injury.",
        B: "Includes steep ascents and descents, sections that are hard to follow, and areas where a trip could lead to a dangerous fall or slide.",
        C: "Features ladders, chains, and sections with a risk of falling or sliding. Trail signage may be inadequate in some areas.",
        D: "Includes rocky terrain, scree slopes, ladders, chains, and steep climbs and descents requiring the use of your hands. Artificial aids are limited, and there are many areas with a risk of falling or sliding.",
        E: "Sustained, demanding rocky terrain and bushwhacking that require constant concentration. Map-reading ability, route-finding skills, and advanced judgment are essential.",
      };

  // The sum as its terms, each with the plus before it, so a line never breaks inside one.
  const terms = i18n._(msg`コース定数 ＝ 1.8 × 時間（h） ＋ 0.3 × 距離（km） ＋ 10 × 登り（km） ＋ 0.6 × 下り（km）`).split(/(?=[＋+])/);
  const jump = "tap-target flex items-center justify-between gap-3 text-lg font-bold leading-snug no-underline";
  const source = (
    <p className="text-base leading-7 text-muted">
      <Trans>この目安は、長野県の「信州 山のグレーディング」を参考にしています。</Trans>
    </p>
  );

  return (
    <div className="flex flex-col gap-10 px-4 pt-2 wide:grid wide:grid-cols-[minmax(0,21.25rem)_minmax(0,1fr)] wide:items-start wide:gap-x-10 wide:pt-0 desk:gap-x-16">
      <div className="flex flex-col gap-6">
        <BackLink href="/routes">
          <Trans>コース一覧</Trans>
        </BackLink>
        <h1 className="font-serif text-3xl font-bold text-accent leading-snug">
          <Trans>体力の目安と道の険しさについて</Trans>
        </h1>
        <p className="text-lg leading-8">
          <Trans>
            コースの「体力の目安」と「道の険しさ」は、歩く前に難易度を把握するための目安で、どちらも星の数で表します。星が少ないほど歩きやすいコースです。あくまで簡易的な目安であり、公式の基準ではありません。天候や体調によって負担の感じ方は変わります。
          </Trans>
        </p>
        <nav aria-label={i18n._(msg`目次`)}>
          <ul className="divide-y divide-line/60 border-y border-line/60">
            <li>
              <a href="#physical" className={jump}>
                <Trans>体力の目安（体力度）</Trans>
                <JumpIcon />
              </a>
            </li>
            <li>
              <a href="#technical" className={jump}>
                <Trans>道の険しさ（技術的難易度）</Trans>
                <JumpIcon />
              </a>
            </li>
          </ul>
        </nav>
        <div className="hidden wide:block">{source}</div>
      </div>

      <div className="flex min-w-0 flex-col gap-12">
        <section id="physical" className="flex scroll-mt-20 flex-col gap-4 text-lg leading-8 wide:scroll-mt-4">
          <h2 className={bookHeading}>
            <Trans>体力の目安（体力度）</Trans>
          </h2>
          <p>
            <Trans>
            鹿屋体育大学の山本正嘉教授らによる基準式を使用します。歩く時間、距離、登りと下りの高さから、「コース定数」という数字を出します。この数字が大きいほど体力を消耗します。
          </Trans>
          </p>
          {/* Each term of the sum stays whole; the words are the approved ones (2026-12-24, user: never change them). */}
          <p className="rounded-lg bg-surface px-5 py-4 font-bold">
            {terms.map((part, i) => (
              <span key={i} className="inline-block whitespace-pre">
                {part}
              </span>
            ))}
          </p>
          <p>
            <Trans>
            例えば、所要時間4時間・距離8km・登り500m・下り500mの場合、1.8×4 ＋
            0.3×8 ＋ 10×0.5 ＋ 0.6×0.5 ＝ 14.9 となり、星1つとなります。
          </Trans>
          </p>
          {/* Two of the prefecture's ten levels to a star: the constant's range for each star. */}
          <ul className="divide-y divide-line/60 border-y border-line/60">
            {Array.from({ length: STAR_COUNT }, (_, i) => {
              const low = i === 0 ? null : PHYSICAL_LEVEL_UPPER_BOUNDS[2 * i - 1];
              const high = i === STAR_COUNT - 1 ? null : PHYSICAL_LEVEL_UPPER_BOUNDS[2 * i + 1];
              return (
                <li key={i} className="flex min-h-14 items-center justify-between gap-4 font-bold tabular-nums">
                  <span className="text-2xl">
                    <Stars n={i + 1} />
                  </span>
                  <span className="text-xl">{low === null ? `〜 ${high}` : high === null ? `${low} 〜` : `${low} 〜 ${high}`}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-base leading-7 text-muted">
            <Trans>
            数字は目安です。星の数は、この計算結果をもとに当サイトの運営者がコースごとに算出しています。
          </Trans>
          </p>
        </section>

        <section id="technical" className="flex scroll-mt-20 flex-col gap-4 text-lg leading-8 wide:scroll-mt-4">
          <h2 className={bookHeading}>
            <Trans>道の険しさ（技術的難易度）</Trans>
          </h2>
          <dl className="divide-y divide-line/60 border-y border-line/60">
            {TECHNICAL_LEVELS.map((level) => (
              <div key={level} className="flex flex-col gap-2 py-4 desk:grid desk:grid-cols-[10.5rem_minmax(0,1fr)] desk:items-baseline desk:gap-6">
                <dt className="text-2xl">
                  <Stars n={technicalStars(level)} />
                </dt>
                <dd>{technical[level]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="wide:hidden">{source}</div>
      </div>
    </div>
  );
}

const JumpIcon = () => (
  <span className="shrink-0 rotate-90 wide:rotate-0">
    <ChevronIcon />
  </span>
);
