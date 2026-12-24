import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BookmarkList } from "@/components/BookmarkList";
import { listRallies, listRoutes } from "@/lib/content";
import { listPosts } from "@/lib/posts";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`ブックマーク`) };
}

// The saved ids are on the account or on the device (lib/bookmarks.ts), so the list is put together in the browser.
export default async function BookmarksPage() {
  const i18n = await initLingui();
  const [viewer, routes, rallies, posts] = await Promise.all([getViewer(), listRoutes(), listRallies(), listPosts()]);
  return (
    <div className="flex flex-col gap-8 pt-2 wide:pt-0">
      {/* On a phone the top bar carries the title. */}
      <div className="sr-only wide:not-sr-only">
        <h1 className="font-serif text-3xl font-bold text-accent wide:px-4 wide:text-4xl">
          <Trans>ブックマーク</Trans>
        </h1>
      </div>
      <BookmarkList locale={i18n.locale} signedIn={viewer.signedIn} routes={routes} rallies={rallies} posts={posts} />
    </div>
  );
}
