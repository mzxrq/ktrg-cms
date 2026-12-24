  import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { DirectoryView } from "@/components/places/DirectoryView";
import { TrailMapLoader } from "@/components/map/TrailMapLoader";
import { STUCK_MAP, TWO_COLUMNS } from "@/components/RouteView";
import { WideOnly } from "@/components/WideOnly";
import { initLingui } from "@/i18n/server";
import { listPlaces, listRoutes, pickText, toMapPlace } from "@/lib/content";
import { directoryList, groupCounts, placeGroups, type PlaceGroup } from "@/lib/places";
import { getMapSettings } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`店舗・施設`) };
}

type Props = { searchParams: Promise<{ group?: string; route?: string }> };

// What a walker can use along a course. The list compares and gives the hours, the map says where (beside it on a desktop, a
// button on a phone).
// The directory for visitors: shops, toilets, stations ... along the courses, by kind and by course. Filtering is done
// here from the address (?group=&route=), so the page works and can be shared without JavaScript.
// shortcut: every matching place on one page, fine for a few hundred; add paging before the directory reaches thousands.
export default async function PlacesPage({ searchParams }: Props) {
  const [i18n, params, places, routes, settings] = await Promise.all([initLingui(), searchParams, listPlaces(), listRoutes(), getMapSettings()]);
  const group = placeGroups.find((g): g is PlaceGroup => g === params.group);
  const asked = Number(params.route);
  const route = Number.isInteger(asked) && routes.some((r) => r.order === asked) ? asked : undefined;
  const shown = directoryList(places, { group, route });
  // The tabs count within the chosen course, so a tab is never offered that would show nothing.
  const counts = groupCounts(directoryList(places, { route }));

  const course = routes.find((r) => r.order === route);
  const mapHref = `/map?group=${group ?? "all"}${course ? `&route=${encodeURIComponent(course.id)}` : ""}`;

  return (
    <div className="wide:@container">
    <div className={TWO_COLUMNS}>
    <div className="flex min-w-0 max-w-3xl flex-col gap-6 pt-2">
      <div className="flex flex-col gap-6 px-4 wide:px-0">
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-3xl font-bold text-accent">
            <Trans>店舗・施設</Trans>
          </h1>
          <p className="max-w-prose text-lg leading-8 text-muted">
            <Trans>コース周辺のトイレや店舗・駅・バス停などを一覧で紹介しています。営業時間は変更になる場合があるため、出かける前にご確認ください。</Trans>
          </p>
        </div>
      </div>
      <DirectoryView
        rows={shown.map((p) => {
          const name = pickText(i18n.locale, p.nameJa, p.nameEn);
          return {
            id: p.id,
            name: name?.text ?? p.nameJa,
            nameLang: name?.lang ?? "ja",
            category: p.category,
            icon: p.icon ?? null,
            status: p.status,
            routes: p.routes,
            hours: pickText(i18n.locale, p.hoursJa, p.hoursEn)?.text ?? null,
            photoUrl: p.photoUrl ?? null,
          };
        })}
        counts={counts}
        group={group}
        route={route}
        routes={[...routes].sort((a, b) => a.order - b.order).map((r) => ({ order: r.order, name: pickText(i18n.locale, r.nameJa, r.nameEn)?.text ?? r.nameJa }))}
        mapHref={mapHref}
      />
    </div>
    {shown.length > 0 ? (
      <WideOnly>
        <div className={`hidden ${STUCK_MAP}`}>
          <div className="min-h-0 flex-1">
            <TrailMapLoader stops={[]} line={null} places={shown.map((p) => toMapPlace(i18n.locale, p))} draft={false} settings={settings} placesFirst placesOnly />
          </div>
        </div>
      </WideOnly>
    ) : null}
    </div>
    </div>
  );
}
