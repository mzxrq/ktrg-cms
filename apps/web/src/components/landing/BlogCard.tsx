import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { ChevronIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { formatDay } from "@/lib/format";
import { pickText } from "@/lib/pick-text";
import type { BlogPost } from "@/lib/posts";

/** How many of the newest posts the home page shows. */
export const HOME_POSTS = 3;

/** One post or page as a row: its title (and its day, for a post) and a chevron. The home page's blog and an admin's chosen posts share it. */
export function PostLinkRow({ href, titleJa, titleEn, publishedOn, locale }: { href: string; titleJa: string; titleEn: string | null; publishedOn: string | null; locale: string }) {
  return (
    <li>
      <Link href={href} className="tap-target flex items-center justify-between gap-3 py-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-xl font-bold leading-snug">
            <Localized value={pickText(locale, titleJa, titleEn)} />
          </span>
          {publishedOn ? (
            <time dateTime={publishedOn} className="mt-1 text-base text-muted">
              {formatDay(locale, publishedOn)}
            </time>
          ) : null}
        </span>
        <ChevronIcon />
      </Link>
    </li>
  );
}

/**
 * The newest blog posts on the home page, with a link to the rest. Renders nothing when there are no posts, so a
 * blog that has not started yet leaves no empty box; unlike the notices card, this one does not depend on anything
 * else being there, so the blog is always reachable once a post exists.
 */
export function BlogCard({ posts, locale }: { posts: BlogPost[]; locale: string }) {
  if (posts.length === 0) return null;
  return (
    // id="blog": the home page's quick access link comes down here (QuickLinks).
    <section id="blog" className="mx-auto w-full max-w-5xl scroll-mt-6 px-5 @[42rem]:px-10">
      <h2 className="text-2xl font-bold text-accent">
        <Trans>ブログ</Trans>
      </h2>
      <ul className="mt-2 divide-y divide-line/30">
        {posts.slice(0, HOME_POSTS).map((post) => (
          <PostLinkRow key={post.id} href={`/blog/${post.id}`} titleJa={post.titleJa} titleEn={post.titleEn} publishedOn={post.publishedOn} locale={locale} />
        ))}
      </ul>
      <Link href="/blog" className="tap-target mt-2 flex items-center justify-between gap-3 rounded-full bg-surface px-5 text-xl font-bold text-accent">
        <Trans>ブログをすべて見る</Trans>
        <ChevronIcon />
      </Link>
    </section>
  );
}
