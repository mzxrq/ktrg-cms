import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { BesideMap } from "@/components/map/PageMap";
import { PlaceSummary } from "@/components/places/PlaceSummary";
import { PlaceThumb } from "@/components/places/PlaceThumb";
import { RouteCard, SpotCard } from "@/components/blog/LinkedCards";
import { HeroPhoto } from "@/components/map/HeroPhoto";
import { SpotGallery } from "@/components/SpotGallery";
import { PlaceFacts } from "@/components/PlaceFacts";
import { RichText } from "@/components/RichText";
import { NameRuby } from "@/components/Ruby";
import { initLingui } from "@/i18n/server";
import { getRoute, getSpot, listPlaces, listRoutes, pickText, toMapPlace } from "@/lib/content";
import { formatDay } from "@/lib/format";

type Props = { params: Promise<{ id: string }> };

const findPlace = async (id: string) => (await listPlaces()).find((p) => p.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i18n = await initLingui();
  const place = await findPlace((await params).id);
  return { title: place ? (pickText(i18n.locale, place.nameJa, place.nameEn)?.text ?? place.nameJa) : undefined };
}

// One place of the directory. Only published places with a checked position reach the web app, so anything else is a 404.
export default async function PlacePage({ params }: Props) {
  const [i18n, { id }] = await Promise.all([initLingui(), params]);
  const [places, routes] = await Promise.all([listPlaces(), listRoutes()]);
  const place = places.find((p) => p.id === id);
  if (!place) notFound();
  const locale = i18n.locale;
  const name = pickText(locale, place.nameJa, place.nameEn);
  const description = pickText(locale, place.descriptionJa, place.descriptionEn);
  const course = routes.find((r) => place.routes.includes(r.order)) ?? null;
  const near = place.nearSpotId ? ((await getSpot(place.nearSpotId)) ?? null) : null;
  const detail = course ? ((await getRoute(course.id)) ?? null) : null;
  // Its course's other places are on the map too; itself always, on a course or not.
  const mapPlaces = [place, ...(course ? places.filter((p) => p.id !== place.id && p.status !== "gone" && p.routes.includes(course.order)) : [])];
  // The main photo stays at the top; the others follow in a row of their own.
  const morePhotos = (place.photos ?? []).filter((p) => p.url !== place.photoUrl);
  // The place alone, not its course: the map opens its sheet over the whole map, and 戻る comes back to that.
  const mapHref = `/map?place=${encodeURIComponent(place.id)}`;

  const facts = {
    category: place.category,
    icon: place.icon ?? null,
    name: name?.text ?? place.nameJa,
    address: pickText(locale, place.addressJa ?? "", place.addressEn ?? null)?.text || null,
    phone: place.phone ?? null,
    hours: pickText(locale, place.hoursJa, place.hoursEn)?.text ?? null,
    closedDays: pickText(locale, place.closedDaysJa, place.closedDaysEn)?.text ?? null,
    website: place.website ?? null,
    status: place.status,
    checked: place.lastVerified ? formatDay(locale, place.lastVerified) : null,
  };

  return (
    <BesideMap here={place.id} route={detail} places={mapPlaces.map((p) => toMapPlace(locale, p))} i18n={i18n}>
      <div className="flex flex-col gap-6 pt-2">
        <div className="px-4 empty:hidden">
          <BackLink href="/places">
            <Trans>店舗・施設</Trans>
          </BackLink>
        </div>

        <div className="flex flex-col gap-4 px-4">
          {place.photoUrl ? (
            <HeroPhoto photo={{ src: place.photoUrl, alt: name?.text ?? place.nameJa, credit: place.photoCredit ?? null }} placeholder={false} />
          ) : null}
          <div className="flex items-center gap-4">
            {place.photoUrl ? null : <PlaceThumb place={{ category: place.category, icon: place.icon, photoUrl: null }} />}
            <h1 lang={name?.lang} className="min-w-0 font-serif text-3xl font-bold leading-snug text-accent has-[rt]:pt-3">
              <NameRuby title={name} reading={place.nameKana} />
            </h1>
          </div>
          <PlaceSummary place={facts} at={place.position} mapHref={mapHref} />
          {description ? (
            <div lang={description.lang} className="whitespace-pre-line text-lg leading-8">
              <RichText text={description.text} lang={description.lang} />
            </div>
          ) : null}
          <PlaceFacts place={facts} brief />
        </div>

      {morePhotos.length > 0 ? (
        <section className="flex flex-col gap-2 px-4">
          <h2 className="border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">
            <Trans>写真</Trans>
          </h2>
          <SpotGallery photos={morePhotos} alt={name?.text ?? place.nameJa} locale={locale} />
        </section>
      ) : null}

      {course || near ? (
        <section className="flex flex-col gap-4 px-4">
          <h2 className="border-l-4 border-brand pl-3 font-serif text-xl font-bold text-accent">
            <Trans>近くのコース・スポット</Trans>
          </h2>
          {near ? <SpotCard spot={near} locale={locale} /> : null}
          {course ? <RouteCard route={course} locale={locale} /> : null}
        </section>
      ) : null}
      </div>
    </BesideMap>
  );
}
