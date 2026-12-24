import { AdminOnlyBadge } from "@/components/AdminOnlyBadge";
import { PlaceLine } from "@/components/PlaceLine";
import { NameRuby } from "@/components/Ruby";
import type { RouteSummary } from "@/lib/content";
import { municipalityName } from "@/lib/municipalities";
import { pickText } from "@/lib/pick-text";

/** Courses still in preparation, one short row each: number, name and area. Nothing to open, so no photo and no arrow; the heading above says 準備中 once. */
export function SoonCourses({ routes, locale }: { routes: RouteSummary[]; locale: string }) {
  return (
    <ul className="border-t border-line @[42rem]:grid @[42rem]:grid-cols-2 @[42rem]:gap-x-8">
      {routes.map((route) => (
        <li key={route.id} className="flex items-center gap-3 border-b border-line py-3">
          <span className="badge-pattern relative grid size-10 shrink-0 place-items-center rounded-full bg-line/25 font-serif text-xl font-bold tabular-nums text-muted">{route.order}</span>
          <span className="min-w-0">
            {/* text-pretty: never a lone last character on a line of its own (辺, え, へ) */}
            <span className="block text-pretty text-xl font-bold leading-snug">
              <NameRuby title={pickText(locale, route.nameJa, route.nameEn)} reading={route.nameKana} />
            </span>
            {route.adminOnly ? <AdminOnlyBadge /> : null}
            <span className="block text-lg leading-snug text-muted">
              <PlaceLine prefecture={route.prefecture} place={municipalityName(locale, route.municipalities)} locale={locale} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
