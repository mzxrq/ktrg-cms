import Link from "next/link";
import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { buttonStyle } from "@/components/button";
import { ChevronIcon, DownloadIcon, PlayIcon } from "@/components/icons";
import { TurnSign } from "@/components/navigation/NavigationHud";
import { Inlines } from "@/components/RichText";
import { RoutePhoto } from "@/components/RoutePhoto";
import { bookDown, bookHeading, bookPaper, MoundSeal } from "@/components/StampBook";
import type { Help, Step } from "@/lib/help-content";
import { parseRich } from "@/lib/rich-text";
import { Body } from "./PageViews";

export interface GuideCourse {
  order: number;
  name: string;
  photoUrl: string | null;
}

const partId = (i: number) => `part-${i + 1}`;
const textLink = "tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4";

/** The app's own button, sign or stamp page as a picture: the real words and look, so it is known again when met. Not pressable. */
function Picture({ step, course, signedIn }: { step: Step; course: GuideCourse | undefined; signedIn: boolean }) {
  const { t } = useLingui();
  if (step.picture === "register") {
    return signedIn ? null : (
      <Link href="/register" className={buttonStyle("secondary", "lg", "flex w-full self-start")}>
        <Trans>新規登録</Trans>
      </Link>
    );
  }
  if (step.picture === "course") {
    return course ? (
      <figure className="flex flex-col gap-2">
        <span className="relative block aspect-[3/2] overflow-hidden rounded-lg">
          <RoutePhoto src={course.photoUrl} alt="" />
        </span>
        <figcaption className="text-base text-muted">
          <Trans>コース{course.order}</Trans> {course.name}
        </figcaption>
      </figure>
    ) : null;
  }
  const button = (kind: "action" | "primary" | "secondary", label: ReactNode) => <span className={buttonStyle(kind, "md", "flex w-full py-1 text-center leading-snug")}>{label}</span>;
  const pictures: Partial<Record<NonNullable<Step["picture"]>, ReactNode>> = {
    access: button("secondary", t`アクセス（電車・バス）`),
    offline: button("secondary", <><DownloadIcon />{t`オフライン`}</>),
    navigation: (
      <>
        <span className="flex items-center gap-4 rounded-lg border border-line/30 bg-paper px-4 py-3">
          <TurnSign sign="left" size="size-12" />
          <span className="font-bold tabular-nums">
            <span className="block text-lg leading-snug">{t`${"120m"}先`}</span>
            <span className="block text-3xl leading-tight">{t`左折`}</span>
          </span>
        </span>
        {button("primary", <><PlayIcon size={24} filled />{t`ナビ開始`}</>)}
      </>
    ),
    stamp: button("action", t`スタンプを押す`),
    book: (
      <span lang="ja" className={`${bookPaper} flex h-56 flex-row-reverse items-center justify-between px-5 py-4`}>
        <span className={`${bookDown} self-start font-serif text-2xl font-bold leading-tight`}>薬王菩薩本事品</span>
        <MoundSeal held className="size-32" />
        <span className={`${bookDown} self-end text-base text-muted`}>十二月二十日</span>
      </span>
    ),
  };
  if (!step.picture) return null;
  return (
    <figure className="flex flex-col gap-2">
      <div aria-hidden="true" className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        {pictures[step.picture]}
      </div>
      <figcaption className="text-base text-muted">{step.caption}</figcaption>
    </figure>
  );
}

/**
 * The guide: the day of a walk in order, each step with the button to look for, then the problems met on the trail. A guide an
 * editor wrote in the admin has titles and texts only, so it is one plain list of steps.
 */
export function GuideView({ help, course, signedIn }: { help: Help; course?: GuideCourse; signedIn: boolean }) {
  const { t } = useLingui();
  const parts: { title?: string; steps: { step: Step; n: number }[] }[] = [];
  help.steps.forEach((step, i) => {
    if (step.part || parts.length === 0) parts.push({ title: step.part, steps: [] });
    parts.at(-1)!.steps.push({ step, n: i + 1 });
  });
  const problems = help.faqs.filter((f) => f.onGuide);
  const jumps = [...parts.flatMap((p, i) => (p.title ? [{ id: partId(i), label: p.title }] : [])), ...(problems.length > 0 ? [{ id: "trouble", label: t`困ったときは` }] : [])];
  const note = help.guideNote ? (
    <p className="border-l-4 border-accent py-1 pl-4 text-lg leading-8">
      <Inlines parts={parseRich(help.guideNote).body} />
    </p>
  ) : null;

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 wide:pt-0">
      <BackLink href="/rallies">
        <Trans>スタンプラリー</Trans>
      </BackLink>
      <div className="flex flex-col gap-10 wide:grid wide:grid-cols-[minmax(0,17.5rem)_minmax(0,1fr)] wide:items-start wide:gap-x-10 desk:gap-x-16">
        <div className="flex flex-col gap-5 wide:sticky wide:top-4">
          <h1 className="font-serif text-4xl font-bold leading-snug text-accent">{help.guideTitle}</h1>
          <div className="whitespace-pre-line text-lg leading-8">
            <Body text={help.guideIntro} />
          </div>
          {jumps.length > 1 ? (
            <nav aria-label={t`目次`}>
              <ul className="grid grid-cols-2 gap-2.5 wide:grid-cols-1 wide:gap-0 wide:divide-y wide:divide-line/60 wide:border-y wide:border-line/60">
                {jumps.map((j) => (
                  <li key={j.id}>
                    <a href={`#${j.id}`} className="tap-target flex h-full items-center justify-center rounded-xl border border-ink px-2 py-1.5 text-center text-lg font-bold leading-snug no-underline wide:justify-between wide:rounded-none wide:border-0 wide:px-0 wide:text-left">
                      {j.label}
                      <span className="hidden wide:inline">
                        <ChevronIcon />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          <div className="hidden wide:block">{note}</div>
        </div>

        <div className="@container flex min-w-0 flex-col gap-12">
          {parts.map((part, i) => (
            <section key={i} id={partId(i)} className="flex scroll-mt-20 flex-col gap-4 wide:scroll-mt-4">
              {part.title ? <h2 className={bookHeading}>{part.title}</h2> : null}
              <ol start={part.steps[0]?.n} className="divide-y divide-line/60 border-t border-line/60">
                {part.steps.map(({ step, n }) => (
                  <li key={n} className={`grid gap-4 py-6 ${step.picture ? "@[40rem]:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] @[40rem]:gap-x-10" : ""}`}>
                    <div className="flex flex-col gap-3">
                      <h3 className="flex items-center gap-3.5 text-[1.375rem] font-bold leading-snug text-ink">
                        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-accent tabular-nums text-accent">
                          {n}
                        </span>
                        {step.title}
                      </h3>
                      <div className="whitespace-pre-line text-lg leading-8">
                        <Body text={step.text} />
                      </div>
                      {step.link ? (
                        <Link href={step.link.href} className={textLink}>
                          {step.link.label}
                          <ChevronIcon />
                        </Link>
                      ) : null}
                    </div>
                    <Picture step={step} course={course} signedIn={signedIn} />
                  </li>
                ))}
              </ol>
              {i === 0 ? <div className="wide:hidden">{note}</div> : null}
            </section>
          ))}

          <section id="trouble" className="flex scroll-mt-20 flex-col gap-4 wide:scroll-mt-4">
            {problems.length > 0 ? (
              <>
                <h2 className={bookHeading}>
                  <Trans>困ったときは</Trans>
                </h2>
                <ul className="divide-y divide-line/60 border-y border-line/60">
                  {problems.map((f) => (
                    <li key={f.question}>
                      <details className="group">
                        <summary className="tap-target flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-xl font-bold leading-snug [&::-webkit-details-marker]:hidden">
                          {f.question}
                          <span className="shrink-0 rotate-90 transition-transform group-open:-rotate-90">
                            <ChevronIcon />
                          </span>
                        </summary>
                        <div className="whitespace-pre-line pb-5 text-lg leading-8">
                          <Body text={f.answer} />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <Link href="/faq" className={textLink}>
              <Trans>よくあるご質問をすべて見る</Trans>
              <ChevronIcon />
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
