import Link from "next/link";
import { Localized } from "@/components/Localized";
import { RoutePhoto } from "@/components/RoutePhoto";
import { formatDay } from "@/lib/format";
import { pickText } from "@/lib/pick-text";
import type { BlogPost } from "@/lib/posts";

/**
 * A post in a list: its photo, and beside it the headline with the date and its first topic. `lead` is the newest post:
 * the photo large (edge to edge on a phone), the headline under it.
 */
export function PostRow({ post, locale, lead = false }: { post: BlogPost; locale: string; lead?: boolean }) {
  const title = pickText(locale, post.titleJa, post.titleEn);
  const topic = post.tags?.[0];
  const words = (
    <span className={`flex min-w-0 flex-1 flex-col gap-1.5 ${lead ? "px-4 wide:px-0" : ""}`}>
      <span className={`font-bold text-ink group-hover:underline ${lead ? "text-balance text-2xl leading-snug wide:text-3xl" : "text-lg leading-normal"}`}>
        <Localized value={title} />
      </span>
      <span className="flex flex-wrap gap-x-4 text-base text-muted">
        <time dateTime={post.publishedOn}>{formatDay(locale, post.publishedOn)}</time>
        {topic ? <Localized value={pickText(locale, topic.nameJa, topic.nameEn)} tag={false} /> : null}
      </span>
    </span>
  );
  return (
    <Link href={`/blog/${post.id}`} className={`group flex no-underline ${lead ? "flex-col gap-3.5" : "tap-target gap-4 py-4"}`}>
      {post.coverPhotoUrl ? (
        <span className={`relative block shrink-0 overflow-hidden ${lead ? "aspect-[3/2] wide:rounded-lg" : "aspect-[4/3] w-28 self-start rounded-md @sm:w-31 @lg:w-40"}`}>
          <RoutePhoto src={post.coverPhotoUrl} alt="" />
        </span>
      ) : null}
      {words}
    </Link>
  );
}
