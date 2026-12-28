"use client";

import { versionFrom, withVersion } from "@/lib/admin/setting-version";
import { useState, type ReactNode } from "react";
import type { I18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { useLingui } from "@lingui/react/macro";
import { useHomeWords } from "@/components/landing/useHomeWords";
import type { HomeSlot } from "@/lib/home-text";
import { useOtherI18n } from "./useOtherI18n";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { AdminSaveBar } from "./AdminSaveBar";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode } from "@/lib/api-error";
import { pageShown, pageToSave, type PageKey, type PageLang, type PageText } from "@/lib/page-text";
import { BlockEditorLoader } from "./BlockEditorLoader";
import { Field, Section, TextInput, adminTab, adminTabRow } from "./fields";
import { HomeTextFields } from "./HomeTextFields";
import { PagePreview, type HomeData } from "./PagePreview";

import { confirmDialog } from "@/components/ConfirmDialog";
import { showToast } from "@/lib/admin/toast";
import { readJson } from "@/lib/read-json";

type Lang = "ja" | "en";

/** The app's own words of the home page in the language of `i18n` (the admin's own language when it is null). */
function WordsIn({ children }: { children: (words: Record<HomeSlot, string>) => ReactNode }) {
  return children(useHomeWords());
}
function Words({ i18n, children }: { i18n: I18n | null; children: (words: Record<HomeSlot, string>) => ReactNode }) {
  return i18n ? (
    <I18nProvider i18n={i18n}>
      <WordsIn>{children}</WordsIn>
    </I18nProvider>
  ) : (
    <WordsIn>{children}</WordsIn>
  );
}

// 管理 > ページ > one page. Each language has a title and a text. A language that was never written starts from
// the text the app has now, so nothing is typed from nothing; emptying both boxes brings the built-in page back.
export function PageTextEditor({ pageKey, saved, version: readVersion, builtIn, locale, home }: { pageKey: PageKey; saved: PageText | null; /** When it was last saved, as read (see setting-version.ts). */ version?: string | null; home?: HomeData; builtIn: PageText; locale: string }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const start = (lang: Lang): PageLang => (saved && (saved[lang].title !== "" || saved[lang].body !== "") ? saved[lang] : builtIn[lang]);
  const [done, setDone] = useState<PageText>(() => ({ ja: start("ja"), en: start("en") }));
  const [version, setVersion] = useState(readVersion);
  const [text, setText] = useState<PageText>(done);
  const [busy, setBusy] = useState(false);
  const adminLang: Lang = locale === "en" ? "en" : "ja";
  // One tab per language, and for the home page a last tab for the preview: the page is edited one language at a time.
  const [view, setView] = useState<Lang | "preview">(adminLang);
  const otherI18n = useOtherI18n(adminLang, view === "preview" ? null : view);
  const dirty = JSON.stringify(text) !== JSON.stringify(done);
  const edit = (lang: Lang, patch: Partial<PageLang>) => {
    showToast(null);
    setText((cur) => ({ ...cur, [lang]: { ...cur[lang], ...patch } }));
  };

  useUnsavedGuard(dirty);

  const names: Record<PageKey, string> = { home: t`ホーム`, faq: t`よくあるご質問`, guide: t`ガイド`, terms: t`利用規約`, privacy: t`プライバシーポリシー` };
  const langs: { lang: Lang; name: string }[] = [
    { lang: "ja", name: t`日本語` },
    { lang: "en", name: "English" },
  ];

  async function save() {
    if (!(await confirmDialog({ title: t`サイトに反映しますか？`, body: t`この文章は本番サイトに即時反映されます。保存しますか？`, yes: t`保存する` }))) return;
    setBusy(true);
    showToast(null);
    try {
      const res = await fetch(withVersion(`/api/v1/admin/settings/pages/${pageKey}`, version), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(pageToSave(text, builtIn)),
      });
      const json = await readJson<{ ok?: unknown; error?: unknown }>(res);
      if (res.ok && json?.ok === true) {
        const shown = pageShown(pageToSave(text, builtIn), builtIn);
        setText(shown);
        setDone(shown);
        setVersion(versionFrom(json));
        showToast({ kind: "ok", text: t`保存しました。サイトに反映されています。` });
      } else showToast({ kind: "error", text: messages[json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json)] });
    } catch {
      showToast({ kind: "error", text: messages.network });
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-3 lg:-mx-8 lg:px-8">
        <h1 className="order-last min-w-0 basis-full break-words text-2xl font-bold lg:order-none lg:basis-0 lg:flex-1">{names[pageKey]}</h1>
        <a href={pageKey === "home" ? "/" : `/${pageKey}`} target="_blank" rel="noreferrer" className="text-base font-bold text-accent underline underline-offset-4">
          {t`公開サイトで見る`}
        </a>
      </div>

      <p role="note" className="rounded-2xl border-2 border-caution bg-paper p-4 text-lg font-bold leading-snug">
        {t`本番サイトに表示される文章です。保存するとすぐにすべての利用者の画面へ反映されます。`}
      </p>
      {pageKey === "home" ? (
        <p className="rounded-2xl bg-surface p-4 text-base leading-7">{t`各欄には現在公開中の文章が表示されており、変更した欄のみ保存されます。写真・コース・お知らせはそれぞれの管理画面から編集してください。`}</p>
      ) : (
      <div className="rounded-2xl bg-surface p-4 text-base leading-7">
        <p className="font-bold">{t`書き方`}</p>
        <ul className="list-disc pl-6">
          <li>{t`見出しは「よくあるご質問」では質問、「ガイド」では手順名として表示されます。見出しの下に本文を入力してください。`}</li>
          {pageKey === "guide" ? <li>{t`区切り線より下は、ページ最下部の注意書きとして表示されます。`}</li> : null}
          {pageKey === "terms" || pageKey === "privacy" ? <li>{t`編集して保存すると、草案の注記や更新日の自動表示は非表示になります。日付などは本文内に記載してください。`}</li> : null}
          <li>{t`タイトルと本文の両方を空にして保存すると、初期テキストに戻ります。`}</li>
        </ul>
      </div>
      )}

      {/* Only the home page: it is boxes. The block editor already looks like the page. The preview is its own tab (a phone frame
          beside the boxes was too small to read and too narrow for the boxes). */}
      <div role="tablist" aria-label={t`表示`} className={adminTabRow}>
        {langs.map(({ lang, name }) => (
          <button key={lang} type="button" role="tab" lang={lang} aria-selected={view === lang} onClick={() => setView(lang)} className={adminTab(view === lang)}>
            {name}
          </button>
        ))}
        {pageKey === "home" ? (
          <button type="button" role="tab" aria-selected={view === "preview"} onClick={() => setView("preview")} className={adminTab(view === "preview")}>
            {t`プレビュー`}
          </button>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-5">
      {pageKey === "home" && view === "preview" ? <PagePreview text={text} locale={locale} home={home} /> : null}
      {langs.map(({ lang, name }) => {
        if (view !== lang) return null;
        if (pageKey === "home") {
          // The boxes start with the app's own words in this language: the other language's are loaded when its tab opens.
          const ready = lang === adminLang || otherI18n !== null;
          return (
            <Words key={lang} i18n={lang === adminLang ? null : otherI18n}>
              {(words) => <HomeTextFields lang={lang} title={name} body={text[lang].body} builtIn={ready ? words : null} onBody={(body) => edit(lang, { body })} />}
            </Words>
          );
        }
        return (
          <Section key={lang} title={name}>
            <Field label={t`タイトル`} htmlFor={`${pageKey}-${lang}-title`}>
              <TextInput id={`${pageKey}-${lang}-title`} lang={lang} value={text[lang].title} onChange={(v) => edit(lang, { title: v })} maxLength={200} />
            </Field>
            <Field label={t`本文`} htmlFor={`${pageKey}-${lang}-body`}>
              <BlockEditorLoader id={`${pageKey}-${lang}-body`} lang={lang} label={`${name} ${t`本文`}`} value={text[lang].body} onChange={(v) => edit(lang, { body: v })} look={pageKey === "faq" || pageKey === "guide" ? pageKey : undefined} />
            </Field>
            <button type="button" onClick={() => edit(lang, { title: "", body: "" })} className="tap-target w-fit rounded-full border border-line px-5 text-base font-bold">
              {t`${name}を空にして初期テキストに戻す`}
            </button>
          </Section>
        );
      })}
      </div>
      <p className="text-base text-muted" lang={locale}>
        {t`他の言語（ドイツ語など）の利用者には English の文章が表示されます。`}
      </p>
      <AdminSaveBar dirty={dirty} canSave busy={busy} onSave={() => void save()} />
    </div>
  );
}
