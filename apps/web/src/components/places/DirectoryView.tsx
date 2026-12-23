"use client";

import Link from "next/link";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { RoutePhoto } from "@/components/RoutePhoto";
import { ChevronIcon, MapIcon } from "@/components/icons";
import { placePicture } from "@/lib/place-icons";
import { useCategoryNames, useGroupNames, useStatusNames } from "@/components/map/PlacesPanel";
import { placeGroups, type PlaceCategory, type PlaceGroup, type PlaceStatus } from "@/lib/places";

export interface DirectoryRow {
  id: string;
  name: string;
  nameLang: "ja" | "en";
  category: PlaceCategory;
  icon?: string | null;
  status: PlaceStatus;
  /** The course numbers it serves. */
  routes: number[];
  hours: string | null;
  photoUrl: string | null;
}

const tab = (on: boolean) =>
  `tap-target inline-flex shrink-0 items-center whitespace-nowrap border-b-[3px] px-4 text-lg no-underline ${on ? "border-brand font-bold text-ink" : "border-transparent text-muted hover:text-ink"}`;

const href = (group?: PlaceGroup, route?: number) => {
  const q = new URLSearchParams();
  if (group) q.set("group", group);
  if (route !== undefined) q.set("route", String(route));
  const s = q.toString();
  return s ? `/places?${s}` : "/places";
};

/** A place's photo, or until it has one the drawn picture of what it is, on white as the pictures are drawn for it. */
function Thumb({ place }: { place: DirectoryRow }) {
  return (
    <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-white shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]" aria-hidden="true">
      {place.photoUrl ? (
        <RoutePhoto src={place.photoUrl} alt="" />
      ) : (
        <svg viewBox="0 0 24 24" className="size-11" focusable="false" dangerouslySetInnerHTML={{ __html: placePicture(place.category, place.icon) }} />
      )}
    </span>
  );
}

/**
 * The shops and facilities along the courses: a tab per group (only groups with places), a course filter that works
 * without JavaScript (a plain GET form), then one row per place linking to its page.
 */
export function DirectoryView({
  rows,
  counts,
  group,
  route,
  routes,
  mapHref,
}: {
  rows: DirectoryRow[];
  counts: Partial<Record<PlaceGroup, number>>;
  group?: PlaceGroup;
  route?: number;
  /** Every course for the filter: number and name in the visitor's language. */
  routes: { order: number; name: string }[];
  /** マップ with the same kind and course chosen; offered where the map is not beside the list. */
  mapHref: string;
}) {
  const { t, i18n } = useLingui();
  const groupNames = useGroupNames();
  const categoryNames = useCategoryNames();
  const statusNames = useStatusNames();
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label={t`種類`} className="overflow-x-auto border-b border-line">
        <ul className="flex">
          <li>
            <Link href={href(undefined, route)} aria-current={group ? undefined : "page"} className={tab(!group)}>
              {t`すべて`}
            </Link>
          </li>
          {placeGroups
            .filter((g) => counts[g])
            .map((g) => (
              <li key={g}>
                <Link href={href(g, route)} aria-current={g === group ? "page" : undefined} className={tab(g === group)}>
                  {groupNames[g]}
                </Link>
              </li>
            ))}
        </ul>
      </nav>

      {routes.length > 0 ? (
        <form action="/places" method="get" autoComplete="off" className="flex flex-wrap items-end gap-3 px-4 wide:px-0">
          {group ? <input type="hidden" name="group" value={group} /> : null}
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-lg font-bold">
            {t`コース`}
            {/* key, and autoComplete off on the form: after Back the browser would put the old choice back in the box while the list shows the new address */}
            <select key={route ?? "all"} name="route" defaultValue={route ?? ""} className="tap-target w-full rounded-xl border-2 border-line bg-paper px-4 text-lg font-normal text-ink">
              <option value="">{t`すべてのコース`}</option>
              {routes.map((r) => (
                <option key={r.order} value={r.order}>
                  {r.order}. {r.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonStyle("secondary", "md", "inline-flex")}>
            {t`絞り込む`}
          </button>
        </form>
      ) : null}

      <div className="flex min-h-12 items-center justify-between gap-3 px-4 wide:px-0">
        <p className="text-lg text-muted" aria-live="polite">
          {t`${rows.length}件`}
        </p>
        {rows.length > 0 ? (
          <Link href={mapHref} className={buttonStyle("secondary", "md", "inline-flex @4xl:hidden")}>
            <MapIcon />
            {t`地図で見る`}
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="mx-4 rounded-lg bg-surface p-5 text-lg wide:mx-0">{t`該当する店舗・施設はありません。`}</p>
      ) : (
        <ul className="list-in mx-4 flex flex-col gap-3 wide:mx-0">
          {rows.map((p) => (
            <li key={p.id} data-place={p.id} className="rounded-lg bg-surface">
              <Link href={`/places/${p.id}`} className="tap-target flex items-center gap-4 rounded-lg p-3 no-underline hover:bg-line/20">
                <Thumb place={p} />
                <span className="min-w-0 flex-1">
                  <span lang={p.nameLang} className="block text-lg font-bold leading-snug">
                    {p.name}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-base text-muted">
                    <span>{categoryNames[p.category]}</span>
                    {p.routes.length > 0 ? <span>{t`コース${p.routes.join(i18n.locale === "ja" ? "、" : ", ")}`}</span> : null}
                    {p.status === "closed" || p.status === "seasonal" ? <span className="font-bold text-ink">{statusNames[p.status]}</span> : null}
                  </span>
                  {p.hours ? <span className="block text-base">{p.hours}</span> : null}
                </span>
                <ChevronIcon />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
