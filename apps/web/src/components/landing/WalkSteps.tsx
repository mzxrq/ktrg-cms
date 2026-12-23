import type { ReactNode } from "react";
import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { ChevronIcon, RouteIcon, StampIcon } from "@/components/icons";
import { Chapter, type Ground } from "@/components/landing/Chapter";
import { SutraScroll } from "@/components/landing/Decor";
import { Walker } from "@/components/Walker";
import type { HomeSlot } from "@/lib/home-text";

/** How a visit goes, in three steps: choose, walk, collect. The heading and the stamp step are the editor's own words (スタンプラリー in the page's texts). */
export function WalkSteps({ w, ground, aside }: { w: Record<HomeSlot, string>; ground: Ground; aside?: ReactNode }) {
  const steps = [
    { icon: <RouteIcon />, title: <Trans>コースを選ぶ</Trans>, text: <Trans>距離、時間、駅やバス停からの行き方を確認できます。</Trans> },
    { icon: <Walker className="h-9" />, title: <Trans>地図と音声案内で歩く</Trans>, text: <Trans>次の曲がり角と、次のスポットまでの距離を案内します。</Trans> },
    { icon: <StampIcon />, title: w.rallyLead, text: w.rallyText },
  ];
  return (
    <Chapter across ground={ground} heading={w.rallyHeading} id="rally-title" decoration={<SutraScroll />} aside={aside} asideSide="left">
      <ol className="flex flex-col gap-6">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-4">
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full border border-ink">
              {step.icon}
            </span>
            <span className="min-w-0">
              <b className="block text-xl leading-snug">
                <span className="mr-2 text-accent tabular-nums">{i + 1}</span>
                {step.title}
              </b>
              <span className="mt-1 block text-lg leading-8">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <Link href="/rallies" className="tap-target inline-flex items-center gap-1 text-lg font-bold text-accent underline underline-offset-4">
        <Trans>スタンプラリーを見る</Trans>
        <ChevronIcon />
      </Link>
    </Chapter>
  );
}
