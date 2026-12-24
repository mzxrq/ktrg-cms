import Link from "next/link";
import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { EmptyState } from "@/components/EmptyState";
import { PostRow } from "@/components/blog/PostRow";
import { initLingui } from "@/i18n/server";
import { listPosts, tagsOf } from "@/lib/posts";
import { TagChips } from "@/components/blog/TagChips";
import { ChevronIcon, ChevronLeftIcon } from "@/components/icons";
import { buttonStyle } from "@/components/button";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`ブログ`) };
}

/** Rows on a page after the top story. */
const PER_PAGE = 15;

// The blog: topics as buttons, the newest post large, then the rest as rows of photo and headline, a few pages of them; on a
// desktop the rows stand beside the newest post (2026-12-24, drawn first). The API sends only what a
// visitor may read, so this page never decides about drafts or posts dated ahead.
export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string; tag?: string }> }) {
  const i18n = await initLingui();
  const query = await searchParams;
  const all = await listPosts();
  const tags = tagsOf(all);
  // One tag's posts: all as rows (no top story). An unknown tag shows every post.
  const tag = tags.find((t) => t.id === query.tag);
  const posts = tag ? await listPosts(tag.id) : all;
  const feature = tag ? undefined : posts[0];
  const rest = tag ? posts : posts.slice(1);
  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(query.page)) || 1));
  const shown = rest.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (n: number) => {
    const p = new URLSearchParams(tag ? { tag: tag.id } : {});
    if (n > 1) p.set("page", String(n));
    return p.size ? `/blog?${p}` : "/blog";
  };
  const pager = buttonStyle("secondary", "md", "inline-flex");
  const lead = page === 1 ? feature : undefined;

  return (
    <div className="flex flex-col gap-6 pt-2 wide:pt-0">
      <div className="flex flex-col gap-5 px-4 wide:px-0">
        {/* On a phone the top bar carries the title. */}
        <div className="sr-only wide:not-sr-only">
          <h1 className="font-serif text-3xl font-bold text-accent wide:text-4xl">
            <Trans>ブログ</Trans>
          </h1>
        </div>
        {posts.length > 0 ? (
          <p className="max-w-prose text-lg leading-8">
            <Trans>葛城修験のコース情報や、現地の様子をお届けします。</Trans>
          </p>
        ) : null}
        <TagChips tags={tags} locale={i18n.locale} current={tag?.id} label={i18n._(msg`タグ`)} />
      </div>

      {posts.length === 0 ? (
        <div className="flex max-w-xl flex-col gap-6 wide:-ml-4">
          <EmptyState title={<Trans>記事はまだありません。</Trans>}>
            <Trans>記事が公開されると、ここに表示されます。</Trans>
          </EmptyState>
          <div className="flex flex-col gap-3 px-4">
            <Link href="/routes" className={buttonStyle("primary", "lg", "flex")}>
              <Trans>コース一覧を見る</Trans>
            </Link>
            <Link href="/story" className={buttonStyle("secondary", "lg", "flex")}>
              <Trans>葛城修験の物語を読む</Trans>
            </Link>
          </div>
        </div>
      ) : (
        <div className={lead && shown.length > 0 ? "flex wide:max-w-3xl flex-col gap-6 xl:grid xl:max-w-none xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:items-start xl:gap-14" : "flex wide:max-w-3xl flex-col gap-6"}>
          {lead ? (
            <div className="xl:sticky xl:top-8">
              <PostRow post={lead} locale={i18n.locale} lead />
            </div>
          ) : null}

          {shown.length > 0 ? (
            <div className="@container flex flex-col gap-6 px-4 wide:px-0">
              <section aria-label={i18n._(msg`記事一覧`)}>
                <ul className="list-in divide-y divide-line/60 border-y border-line/60">
                  {shown.map((post) => (
                    <li key={post.id}>
                      <PostRow post={post} locale={i18n.locale} />
                    </li>
                  ))}
                </ul>
              </section>
              {pages > 1 ? (
                <nav aria-label={i18n._(msg`ページ移動`)} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {page > 1 ? (
                    <Link href={href(page - 1)} className={pager}>
                      <ChevronLeftIcon size={22} />
                      <Trans>前へ</Trans>
                    </Link>
                  ) : (
                    <span />
                  )}
                  <span className="text-lg tabular-nums">
                    {page} / {pages}
                  </span>
                  {page < pages ? (
                    <Link href={href(page + 1)} className={pager}>
                      <Trans>次へ</Trans>
                      <ChevronIcon size={22} />
                    </Link>
                  ) : (
                    <span />
                  )}
                </nav>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
