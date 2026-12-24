import Link from "next/link";
import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { WalkSize } from "@/components/RouteStats";
import type { RouteSummary } from "@/lib/content";
import { pickText, type Picked } from "@/lib/pick-text";

/** One line onward between two rules: a few words over a name. In the colour of the ground it stands on (the story's sea is dark). */
export function LinkRow({ href, over, name }: { href: string; over: ReactNode; name: Picked | null }) {
  return (
    <Link href={href} className="flex min-h-18 items-center justify-between gap-3 border-y border-current py-2.5 text-inherit no-underline [&>svg]:shrink-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex flex-wrap text-lg [&>p]:mt-0 [&>p]:text-lg [&>p]:font-normal">{over}</div>
        <strong className="text-xl leading-snug">
          <Localized value={name} />
        </strong>
      </div>
      <ChevronIcon />
    </Link>
  );
}

export function CourseRow({ course, locale }: { course: RouteSummary; locale: string }) {
  return (
    <LinkRow
      href={`/routes/${course.id}`}
      name={pickText(locale, course.nameJa, course.nameEn)}
      over={
        <>
          <Trans>コース{course.order}</Trans>
          {course.distanceKm !== null ? "・" : null}
          <WalkSize route={{ ...course, elevationGainM: null }} />
        </>
      }
    />
  );
}
