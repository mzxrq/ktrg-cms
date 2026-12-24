import type { Metadata } from "next";
import { seoMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { Localized } from "@/components/Localized";
import { NearbyPlaces, type Nearby } from "@/components/NearbyPlaces";
import { PlaceFacts } from "@/components/PlaceFacts";
import { BookmarkButton } from "@/components/BookmarkButton";
import { RichBody } from "@/components/RichBody";
import { RoutePhoto } from "@/components/RoutePhoto";
import { Avatar } from "@/components/blog/Avatar";
import { CommentSection } from "@/components/blog/CommentSection";
import { PostRow } from "@/components/blog/PostRow";
import { CourseRow, LinkRow } from "@/components/LinkRow";
import { PointKindName } from "@/components/PointKindName";
import { bookHeading } from "@/components/StampBook";
import { Zoomable } from "@/components/Zoomable";
import { ShareButtons } from "@/components/ShareButtons";
import { initLingui } from "@/i18n/server";
import { getSpot, inlinePlaces, listPlaces, listRoutes, mentionsPlace } from "@/lib/content";
import { formatDay } from "@/lib/format";
import { pickText } from "@/lib/pick-text";
import { distanceMeters } from "@/lib/places";
import { getPost, listComments, listPosts } from "@/lib/posts";
import { getViewer } from "@/lib/viewer";
import { buttonStyle } from "@/components/button";

type Props = { params: Promise<{ id: string }> };

/** The places shown under a post: those within this far of its place (straight line), at most this many. */
const NEARBY_METERS = 1000;
const NEARBY_MAX = 5;
/** How many other posts a post suggests. */
const MORE_POSTS = 3;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i18n = await initLingui();
  const post = await getPost((await params).id);
  return post ? seoMetadata(i18n.locale, post, pickText(i18n.locale, post.titleJa, post.titleEn)?.text, post.coverPhotoUrl) : {};
}

// One blog post: a big photo (above the title on a phone), the headline with who and when, the text, what the post is about (a
// course, a stop, a place with its details and what is around it), then sharing, the comments and other posts; on a desktop
// the other posts and sharing stand in a column beside it (2026-12-24, drawn first). A draft, or a post dated ahead, is not
// sent by the API, so it reads as "not found" here.
export default async function BlogPostPage({ params }: Props) {
  const i18n = await initLingui();
  const id = (await params).id;
  const post = await getPost(id);
  if (!post) notFound();
  const locale = i18n.locale;

  const [viewer, posts, comments, routes, places, spot] = await Promise.all([
    getViewer(),
    listPosts(),
    listComments(post.id),
    post.routeId || post.placeId ? listRoutes() : Promise.resolve([]),
    post.placeId || mentionsPlace(post.bodyJa) || mentionsPlace(post.bodyEn) ? listPlaces() : Promise.resolve([]),
    post.spotId ? getSpot(post.spotId) : Promise.resolve(undefined),
  ]);

  const title = pickText(locale, post.titleJa, post.titleEn);
  const body = pickText(locale, post.bodyJa, post.bodyEn);
  const author = pickText(locale, post.authorNameJa, post.authorNameEn);
  const others = posts.filter((p) => p.id !== post.id).slice(0, MORE_POSTS);

  const route = post.routeId ? (routes.find((r) => r.id === post.routeId) ?? null) : null;
  // The place the post is about (published and checked ones only, as everywhere), and what is around it.
  const place = places.find((p) => p.id === post.placeId) ?? null;
  const placeName = place ? pickText(locale, place.nameJa, place.nameEn) : null;
  const nearby: Nearby[] = place
    ? places
        .filter((p) => p.id !== place.id)
        .map((p) => ({ p, meters: distanceMeters(place.position, p.position) }))
        .filter(({ meters }) => meters <= NEARBY_METERS)
        .sort((a, b) => a.meters - b.meters)
        .slice(0, NEARBY_MAX)
        .map(({ p, meters }) => {
          const name = pickText(locale, p.nameJa, p.nameEn);
          return { id: p.id, name: name?.text ?? p.nameJa, nameLang: name?.lang ?? "ja", category: p.category, icon: p.icon ?? null, photoUrl: p.photoUrl ?? null, meters };
        })
    : [];
  const hours = place ? pickText(locale, place.hoursJa ?? "", place.hoursEn) : null;
  const closed = place ? pickText(locale, place.closedDaysJa ?? "", place.closedDaysEn) : null;
  // The place alone, not its course: 戻る on the map then comes back to the whole map (only a course's own page opens the course).
  const mapHref = place ? `/map?place=${encodeURIComponent(place.id)}` : null;
  const hasAbout = !!(route || spot || place);

  return (
    <article className="flex wide:max-w-3xl flex-col gap-9 wide:gap-8 xl:grid xl:max-w-none xl:grid-cols-[minmax(0,1fr)_22.5rem] xl:grid-rows-[auto_1fr] xl:gap-x-16">
      <div className="flex min-w-0 flex-col gap-9 wide:gap-8">
        <header className="flex flex-col gap-3.5 px-4 wide:px-0">
          <BackLink href="/blog">
            <Trans>ブログ</Trans>
          </BackLink>
          <h1 className="text-balance font-serif text-3xl font-bold leading-snug text-accent wide:text-4xl wide:leading-snug">
            <Localized value={title} />
          </h1>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-lg">
            <time dateTime={post.publishedOn}>{formatDay(locale, post.publishedOn)}</time>
            {author ? (
              <span className="flex items-center gap-2">
                {post.authorPhotoUrl ? <Avatar src={post.authorPhotoUrl} name={author.text} size={36} /> : null}
                <Localized value={author} />
              </span>
            ) : null}
          </p>
          <BookmarkButton id={post.id} />
        </header>

        {/* -mt-3: the phone's top bar leaves a 12 px strip under it; the photo starts right at the bar. Its credit is in the large view. */}
        {post.coverPhotoUrl ? (
          <div className="relative -mt-3 aspect-[3/2] overflow-hidden bg-surface order-first wide:order-none wide:mt-0 wide:rounded-lg">
            <Zoomable photos={[{ src: post.coverPhotoUrl, alt: title?.text ?? "", credit: post.coverCredit }]}>
              <RoutePhoto src={post.coverPhotoUrl} alt={title?.text ?? ""} />
            </Zoomable>
          </div>
        ) : null}

        {body ? (
          <div className="px-4 wide:px-0">
            <RichBody text={body.text} lang={body.lang} anchor={post.id} places={inlinePlaces(locale, places)} />
          </div>
        ) : null}

        {hasAbout ? (
          <section className="flex flex-col gap-4 px-4 wide:px-0">
            <h2 className={bookHeading}>
              <Trans>記事内のコース・スポット</Trans>
            </h2>
            {route || spot ? (
              <div className="[&>a+a]:border-t-0">
                {route ? <CourseRow course={route} locale={locale} /> : null}
                {spot ? <LinkRow href={`/spots/${spot.id}`} over={spot.kind ? <PointKindName kind={spot.kind} /> : null} name={pickText(locale, spot.nameJa, spot.nameEn)} /> : null}
              </div>
            ) : null}
            {place ? (
              <div className="flex flex-col gap-3">
                <PlaceFacts
                  place={{
                    category: place.category,
                    icon: place.icon ?? null,
                    name: placeName?.text ?? place.nameJa,
                    address: pickText(locale, place.addressJa ?? "", place.addressEn ?? null)?.text || null,
                    phone: place.phone ?? null,
                    hours: hours?.text ?? null,
                    closedDays: closed?.text ?? null,
                    website: place.website ?? null,
                    status: place.status,
                    checked: place.lastVerified ? formatDay(locale, place.lastVerified) : null,
                  }}
                />
                {mapHref ? (
                  <Link href={mapHref} className={buttonStyle("secondary", "lg", "flex")}>
                    <Trans>地図で見る</Trans>
                  </Link>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {nearby.length > 0 ? (
          <section className="flex flex-col gap-3 px-4 wide:px-0">
            <h2 className={bookHeading}>
              <Trans>周辺の施設</Trans>
            </h2>
            <NearbyPlaces places={nearby} />
          </section>
        ) : null}
      </div>

      {/* On a phone: sharing, the comments, then other posts. On a desktop the first and the last share the side column. */}
      <div className="contents xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:flex xl:flex-col xl:gap-11 xl:pt-14">
        <section className="flex flex-col gap-3.5 px-4 wide:px-0 xl:order-last">
          <h2 className={bookHeading}>
            <Trans>この記事を共有する</Trans>
          </h2>
          <ShareButtons title={title?.text ?? ""} large />
        </section>

        {others.length > 0 ? (
          <aside className="@container order-last flex flex-col gap-3.5 px-4 wide:px-0 xl:order-none">
            <h2 className={bookHeading}>
              <Trans>その他の記事</Trans>
            </h2>
            <ul className="divide-y divide-line/60 border-y border-line/60">
              {others.map((p) => (
                <li key={p.id}>
                  <PostRow post={p} locale={locale} />
                </li>
              ))}
            </ul>
            <Link href="/blog" className={buttonStyle("primary", "lg", "flex")}>
              <Trans>記事一覧を見る</Trans>
            </Link>
          </aside>
        ) : null}
      </div>

      <div className="px-4 wide:px-0">
        <CommentSection postId={post.id} comments={comments} signedIn={viewer.signedIn} locale={locale} loginHref={`/login?next=${encodeURIComponent(`/blog/${post.id}`)}`} />
      </div>
    </article>
  );
}
