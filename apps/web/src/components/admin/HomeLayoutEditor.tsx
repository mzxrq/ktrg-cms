"use client";

import { useEffect, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { confirmDialog } from "@/components/ConfirmDialog";
import { useErrorMessages } from "@/components/useErrorMessages";
import { errorKeyFromApi, isServerCode } from "@/lib/api-error";
import { versionFrom, withVersion } from "@/lib/admin/setting-version";
import { fetchRelation } from "@/lib/admin/lists/relation-lookup";
import { showToast } from "@/lib/admin/toast";
import { AUDIENCES, editableList, LOCKED, MAX_POSTS, MAX_SECTIONS, move, newBlockId, withList, type Audience, type HomeLayout, type HomeSection } from "@/lib/home-layout";
import type { PageText } from "@/lib/page-text";
import { readJson } from "@/lib/read-json";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, SortIcon } from "./admin-icons";
import { AdminSaveBar } from "./AdminSaveBar";
import { Field, Section, TextArea, TextInput, adminTab, adminTabRow } from "./fields";
import { PagePreview, type HomeData } from "./PagePreview";
import { PhotoField } from "./PhotoField";
import { RelationPicker } from "./RelationPicker";
import { useUnsavedGuard } from "./useUnsavedGuard";

type Lang = "ja" | "en";
type Kind = Exclude<HomeSection["kind"], "builtin">;

/**
 * 管理 > ページ > ホーム: the order of the home page's sections, for a first visit and for someone signed in, in each language.
 * Drag a row or use the arrows; hide a section (not the notices or 出かける前に, which always show); add words, a photo with a
 * link, or chosen posts. The preview beside it draws the page as it will be saved. Nothing is saved until 保存.
 */
export function HomeLayoutEditor({ initial, version: readVersion, locale, text, home }: { initial: HomeLayout | null; version?: string | null; locale: string; text: PageText; home: HomeData }) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [version, setVersion] = useState(readVersion);
  const [audience, setAudience] = useState<Audience>("first");
  const [lang, setLang] = useState<Lang>(locale === "en" ? "en" : "ja");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);

  const list = editableList(draft, audience, lang);
  const set = (next: HomeSection[]) => {
    showToast(null);
    setDraft(withList(draft, audience, lang, next));
  };
  const change = (id: string, patch: Partial<HomeSection>) => set(list.map((s) => (s.id === id ? ({ ...s, ...patch } as HomeSection) : s)));

  const builtinNames: Record<string, string> = {
    journey: t`歩き方と葛城修験とは`,
    walk: t`いちばん上`,
    notices: t`お知らせ`,
    courses: t`コースと地図`,
    story: t`葛城修験とは`,
    film: t`動画`,
    start: t`さあ、始めましょう`,
    blog: t`ブログ`,
    official: t`公式サイト`,
    tourism: t`観光情報`,
    before: t`出かける前に`,
  };
  const kindNames: Record<Kind, string> = { text: t`文章`, photo: t`写真とURL`, posts: t`記事へのURL` };
  const nameOf = (s: HomeSection) => (s.kind === "builtin" ? (builtinNames[s.id] ?? s.id) : s.kind === "text" ? s.heading || kindNames.text : s.kind === "photo" ? s.caption || kindNames.photo : kindNames.posts);

  function add(kind: Kind) {
    const id = newBlockId(list);
    const block: HomeSection =
      kind === "text" ? { kind, id, hidden: false, heading: "", body: "" } : kind === "photo" ? { kind, id, hidden: false, photoUrl: "", caption: "", url: "", buttonText: "" } : { kind, id, hidden: false, postIds: [] };
    set([...list, block]);
    setOpen(id);
    setAdding(false);
  }

  async function remove(s: HomeSection) {
    if (!(await confirmDialog({ title: t`削除しますか？`, yes: t`削除する` }))) return;
    set(list.filter((x) => x.id !== s.id));
  }

  async function save() {
    if (!(await confirmDialog({ title: t`サイトに反映しますか？`, body: t`この設定は、本番のサイトにすぐ反映されます。保存しますか？`, yes: t`保存する` }))) return;
    setBusy(true);
    showToast(null);
    try {
      const res = await fetch(withVersion("/api/v1/admin/settings/home-layout", version), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft ?? {}),
      });
      const json = await readJson<{ ok?: unknown; error?: unknown }>(res);
      if (res.ok && json?.ok === true) {
        setSaved(draft);
        setVersion(versionFrom(json));
        showToast({ kind: "ok", text: t`保存しました。` });
      } else {
        showToast({ kind: "error", text: messages[json?.ok === false && isServerCode(json.error) ? json.error : errorKeyFromApi(res.status, json)] });
      }
    } catch {
      showToast({ kind: "error", text: messages.network });
    }
    setBusy(false);
  }

  const audienceNames: Record<Audience, string> = { first: t`はじめての方`, member: t`ログイン中` };
  const langs: { lang: Lang; name: string }[] = [
    { lang: "ja", name: t`日本語` },
    { lang: "en", name: "English" },
  ];
  const button = "tap-target rounded-full border border-line px-4 text-lg font-bold disabled:opacity-40";

  return (
    <section aria-labelledby="home-layout" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="flex min-w-0 flex-col gap-4 rounded-3xl bg-surface p-5">
        <h2 id="home-layout" className="text-2xl font-bold">
          {t`並べ替え`}
        </h2>
        <div role="tablist" aria-label={t`表示`} className={adminTabRow}>
          {AUDIENCES.map((a) => (
            <button key={a} type="button" role="tab" aria-selected={audience === a} onClick={() => setAudience(a)} className={adminTab(audience === a)}>
              {audienceNames[a]}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t`表示する言語`} className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold">{t`表示する言語`}</span>
          {langs.map(({ lang: l, name }) => (
            <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`tap-target rounded-full border-2 px-4 text-base font-bold ${lang === l ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink"}`}>
              {name}
            </button>
          ))}
        </div>

        <ol className="flex flex-col gap-2">
          {list.map((s, i) => {
            const locked = s.kind === "builtin" && LOCKED[audience].includes(s.id);
            const name = nameOf(s);
            const editing = open === s.id;
            return (
              <li
                key={s.id}
                onDragOver={(e) => dragFrom !== null && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null) set(move(list, dragFrom, i));
                  setDragFrom(null);
                }}
                className={`flex flex-col gap-3 rounded-xl border border-line bg-paper p-3 ${dragFrom === i ? "opacity-50" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span draggable onDragStart={() => setDragFrom(i)} onDragEnd={() => setDragFrom(null)} className="flex size-10 shrink-0 cursor-grab items-center justify-center rounded-full border border-line" data-tip={t`並べ替え`}>
                    <SortIcon size={20} />
                    <span className="sr-only">{t`並べ替え`}</span>
                  </span>
                  {s.kind === "builtin" ? (
                    <span className={`min-w-32 flex-1 text-lg font-bold ${s.hidden ? "text-muted line-through" : ""}`}>{name}</span>
                  ) : (
                    <button type="button" aria-expanded={editing} onClick={() => setOpen(editing ? null : s.id)} className={`min-w-32 flex-1 break-words text-left text-lg font-bold text-accent underline underline-offset-4 ${s.hidden ? "line-through" : ""}`}>
                      {name}
                    </button>
                  )}
                  {locked ? (
                    <span className="text-base font-bold text-muted">{t`常に表示`}</span>
                  ) : (
                    <button type="button" aria-pressed={s.hidden} onClick={() => change(s.id, { hidden: !s.hidden })} className={button}>
                      {s.hidden ? t`表示する` : t`隠す`}
                    </button>
                  )}
                  <button type="button" disabled={i === 0} onClick={() => set(move(list, i, i - 1))} aria-label={t`上へ`} className={button}>
                    <ArrowUpIcon size={22} />
                  </button>
                  <button type="button" disabled={i === list.length - 1} onClick={() => set(move(list, i, i + 1))} aria-label={t`下へ`} className={button}>
                    <ArrowDownIcon size={22} />
                  </button>
                  {s.kind !== "builtin" ? (
                    <button type="button" onClick={() => void remove(s)} className={button}>
                      {t`削除`}
                    </button>
                  ) : null}
                </div>
                {editing && s.kind !== "builtin" ? <BlockFields section={s} lang={lang} locale={locale} onChange={(patch) => change(s.id, patch)} /> : null}
              </li>
            );
          })}
        </ol>

        {adding ? (
          <div role="group" aria-label={t`セクションを追加`} className="flex flex-wrap gap-2">
            {(["text", "photo", "posts"] as const).map((k) => (
              <button key={k} type="button" onClick={() => add(k)} className={button}>
                {kindNames[k]}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" disabled={list.length >= MAX_SECTIONS} onClick={() => setAdding(true)} className={`${button} flex w-fit items-center gap-2`}>
            <PlusIcon size={20} />
            {t`セクションを追加`}
          </button>
        )}
        <AdminSaveBar dirty={dirty} canSave busy={busy} inPlace onSave={() => void save()} onDiscard={() => setDraft(saved)} />
      </div>

      <div className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto">
        <PagePreview text={text} locale={locale} home={home} layout={{ layout: draft, audience }} />
      </div>
    </section>
  );
}

/** The fields of one added section, in the language being edited. */
function BlockFields({ section, lang, locale, onChange }: { section: Exclude<HomeSection, { kind: "builtin" }>; lang: Lang; locale: string; onChange: (patch: Partial<HomeSection>) => void }) {
  const { t } = useLingui();
  const id = `block-${section.id}`;
  if (section.kind === "text") {
    return (
      <Section title={t`文章`}>
        <Field label={t`見出し`} htmlFor={`${id}-heading`}>
          <TextInput id={`${id}-heading`} lang={lang} value={section.heading} onChange={(heading) => onChange({ heading })} maxLength={100} />
        </Field>
        <Field label={t`文章`} htmlFor={`${id}-body`}>
          <TextArea id={`${id}-body`} lang={lang} value={section.body} onChange={(body) => onChange({ body })} maxLength={4000} />
        </Field>
      </Section>
    );
  }
  if (section.kind === "photo") {
    return (
      <Section title={t`写真とURL`}>
        <PhotoField id={`${id}-photo`} url={section.photoUrl} onChange={(photoUrl) => onChange({ photoUrl })} />
        <Field label={t`写真の説明`} htmlFor={`${id}-caption`}>
          <TextInput id={`${id}-caption`} lang={lang} value={section.caption} onChange={(caption) => onChange({ caption })} maxLength={200} />
        </Field>
        <Field label={t`URL`} htmlFor={`${id}-url`}>
          <TextInput id={`${id}-url`} value={section.url} onChange={(url) => onChange({ url })} maxLength={500} placeholder="https://" />
        </Field>
        <Field label={t`ボタンの文字`} htmlFor={`${id}-button`}>
          <TextInput id={`${id}-button`} lang={lang} value={section.buttonText} onChange={(buttonText) => onChange({ buttonText })} maxLength={40} />
        </Field>
      </Section>
    );
  }
  return (
    <Section title={t`記事へのURL`}>
      <Field label={t`記事を選ぶ`} htmlFor={`${id}-pick`}>
        <RelationPicker id={`${id}-pick`} to="posts" locale={locale} value="" choices={[]} max={0} noneLabel={t`記事を選ぶ`} onChange={(pick) => pick && !section.postIds.includes(pick) && section.postIds.length < MAX_POSTS && onChange({ postIds: [...section.postIds, pick] })} />
      </Field>
      <ul className="flex flex-col gap-2">
        {section.postIds.map((postId) => (
          <li key={postId} className="flex items-center gap-3">
            <PostName id={postId} locale={locale} />
            <button type="button" onClick={() => onChange({ postIds: section.postIds.filter((x) => x !== postId) })} className="tap-target rounded-full border border-line px-4 text-base font-bold">
              {t`解除`}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** A chosen post's title (read by its id), so the list shows names, not ids. */
function PostName({ id, locale }: { id: string; locale: string }) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void fetchRelation("posts", id, locale).then((c) => live && setName(c?.name ?? null));
    return () => {
      live = false;
    };
  }, [id, locale]);
  return <span className="min-w-0 flex-1 break-words text-base font-bold">{name ?? "…"}</span>;
}
