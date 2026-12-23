import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { BackLink } from "@/components/BackLink";
import { ChevronIcon, DetailListIcon, ListIcon } from "@/components/icons";
import { Localized } from "@/components/Localized";
import { SectionBanner } from "@/components/SectionBanner";
import { initLingui } from "@/i18n/server";
import { listRoutes, pickText } from "@/lib/content";
import { customPageIn, customPages } from "@/lib/page-text-server";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`すべてのページ`) };
}

/** One page: its name, and (unless the visitor chose the plain list) what they can do there. */
function LinkRow({ href, children, about, plain }: { href: string; children: ReactNode; about?: ReactNode; plain: boolean }) {
  return (
    <li>
      <Link href={href} className="tap-target flex items-center justify-between gap-3 py-2">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-lg font-bold">{children}</span>
          {about && !plain ? <span className="text-base leading-snug text-muted">{about}</span> : null}
        </span>
        {/* Its own box, so a long description does not squeeze the arrow. */}
        <span className="shrink-0">
          <ChevronIcon />
        </span>
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 px-4">
      <SectionBanner>{title}</SectionBanner>
      <ul className="divide-y divide-line/30 rounded-lg bg-surface px-5 py-2">{children}</ul>
    </section>
  );
}

// Like a grid/list switch (2026-12-04, user): beside the title, an icon each; the word shows where there is room.
const choice = (on: boolean) => `tap-target inline-flex items-center justify-center gap-1.5 rounded-xl border border-ink px-2.5 text-lg font-bold wide:px-3 ${on ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-surface"}`;
const word = "sr-only wide:not-sr-only";

// Every page of the app on one screen, each with what a visitor can do there (2026-12-04, user: 「すべてのページ」, until then
// サイトマップ); `?view=list` is the plain list. The search engines' list is /sitemap.xml.
export default async function SitemapPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const i18n = await initLingui();
  const [listed, pages, { view }] = await Promise.all([listRoutes(), customPages(), searchParams]);
  const routes = [...listed].sort((a, b) => a.order - b.order);
  const plain = view === "list";
  const row = (href: string, name: ReactNode, about?: ReactNode) => (
    <LinkRow href={href} about={about} plain={plain}>
      {name}
    </LinkRow>
  );

  return (
    <div className="page-narrow flex flex-col gap-8 pt-2">
      <div className="flex flex-col gap-6 px-4">
        <BackLink href="/">
          <Trans>ホーム</Trans>
        </BackLink>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-serif text-3xl font-bold text-accent">
            <Trans>すべてのページ</Trans>
          </h1>
          <nav aria-label={i18n._(msg`表示形式`)} className="flex shrink-0 gap-2">
            <Link href="/sitemap" aria-current={plain ? undefined : "page"} title={i18n._(msg`説明付き`)} className={choice(!plain)}>
              <DetailListIcon />
              <span className={word}>
                <Trans>説明付き</Trans>
              </span>
            </Link>
            <Link href="/sitemap?view=list" aria-current={plain ? "page" : undefined} title={i18n._(msg`一覧のみ`)} className={choice(plain)}>
              <ListIcon />
              <span className={word}>
                <Trans>一覧のみ</Trans>
              </span>
            </Link>
          </nav>
        </div>
      </div>

      <Group title={<Trans>ホーム</Trans>}>
        {row("/", <Trans>ホーム</Trans>, <Trans>スタンプの進捗、次のスポット、最新のお知らせをまとめて確認できます。</Trans>)}
        {row("/story", <Trans>葛城修験の物語</Trans>, <Trans>葛城修験の歴史と見どころを読めます。</Trans>)}
      </Group>

      <Group title={<Trans>マップ</Trans>}>
        {row("/map", <Trans>全体マップ</Trans>, <Trans>すべてのコースとスタンプスポットを地図で見られます。ナビもここから始めます。</Trans>)}
        {row("/places", <Trans>店舗・施設</Trans>, <Trans>コース周辺の店舗やトイレ、休憩所などを探せます。</Trans>)}
      </Group>

      <Group title={<Trans>コース</Trans>}>
        {row("/routes", <Trans>コース一覧</Trans>, <Trans>すべてのコースを距離・所要時間・難易度で比較できます。</Trans>)}
        {/* The page's own title, so no new wording; the row explains the stars every course shows. */}
        <LinkRow href="/grading" plain={plain}>
          <Trans>体力の目安と道の険しさについて</Trans>
        </LinkRow>
        {routes
          .filter((route) => route.status === "ready")
          .map((route) => (
            <LinkRow key={route.id} href={`/routes/${route.id}`} plain={plain}>
              <Localized value={pickText(i18n.locale, route.nameJa, route.nameEn)} tag={false} />
            </LinkRow>
          ))}
      </Group>

      <Group title={<Trans>ブログ</Trans>}>
        {row("/blog", <Trans>ブログ一覧</Trans>, <Trans>葛城修験にまつわる記事を読めます。</Trans>)}
        {row("/notices", <Trans>お知らせ</Trans>, <Trans>通行止めなど、運営からのお知らせを確認できます。</Trans>)}
      </Group>

      <Group title={<Trans>スタンプラリー</Trans>}>
        {row("/rallies", <Trans>スタンプラリー</Trans>, <Trans>獲得したスタンプとラリーの進捗を確認できます。</Trans>)}
        {row("/badges", <Trans>バッジ</Trans>, <Trans>コース完歩で獲得できるバッジを確認できます。</Trans>)}
        {row("/guide", <Trans>ガイド</Trans>, <Trans>スタンプの集め方と、アプリの使い方を説明しています。</Trans>)}
      </Group>

      <Group title={<Trans>アカウント</Trans>}>
        {row("/profile", <Trans>プロフィール</Trans>, <Trans>お名前などの登録内容を確認・変更できます。</Trans>)}
        {row("/bookmarks", <Trans>ブックマーク</Trans>, <Trans>ブックマークしたコースやスポットをまとめて確認できます。</Trans>)}
        {row("/login", <Trans>ログイン</Trans>, <Trans>登録済みの方はこちらからログインできます。</Trans>)}
        {row("/register", <Trans>新規登録</Trans>, <Trans>アカウントを作成できます。</Trans>)}
        {row("/settings", <Trans>表示設定</Trans>, <Trans>文字の大きさや画面の見え方を変更できます。</Trans>)}
        {row("/settings/passkeys", <Trans>ログイン方法</Trans>, <Trans>パスキーなどのログイン方法を管理できます。</Trans>)}
      </Group>

      <Group title={<Trans>ご案内</Trans>}>
        {row("/faq", <Trans>よくあるご質問</Trans>, <Trans>よくある質問と回答をまとめています。</Trans>)}
        {row("/status", <Trans>システム状況</Trans>, <Trans>アプリが正常に動いているかを確認できます。</Trans>)}
        {row("/terms", <Trans>利用規約</Trans>, <Trans>アプリをご利用いただく際の規約です。</Trans>)}
        {row("/privacy", <Trans>プライバシーポリシー</Trans>, <Trans>個人情報と位置情報の扱いについて説明しています。</Trans>)}
        {row("/licenses", <Trans>ライセンス情報</Trans>, <Trans>アプリで使っているソフトウェアと地図のライセンスです。</Trans>)}
        {pages.map((page) => (
          <LinkRow key={page.slug} href={`/p/${page.slug}`} plain={plain}>
            {customPageIn(page, i18n.locale).title}
          </LinkRow>
        ))}
      </Group>
    </div>
  );
}
