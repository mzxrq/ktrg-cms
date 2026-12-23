"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { HOME_PHOTO_SLOTS, parseHomeText, writeHomeText, type HomePhotoSlot, type HomeSlot } from "@/lib/home-text";
import { Field, Section, TextArea, TextInput } from "./fields";
import { PhotoField } from "./PhotoField";

const LONG: readonly HomeSlot[] = ["leadText", "rallyText", "storyText"];

/** One language's boxes for the home page, in the page's own order. An empty box shows the app's words, given here as a hint. */
export function HomeTextFields({ lang, title, body, builtIn, onBody }: { lang: "ja" | "en"; title: string; body: string; /** The app's own words in this language (null while they load). */ builtIn: Record<HomeSlot, string> | null; onBody: (body: string) => void }) {
  const { t } = useLingui();
  const text = parseHomeText(body);
  const groups: { name: string; slots: { slot: HomeSlot; label: string }[] }[] = [
    { name: t`いちばん上`, slots: [{ slot: "heroLine", label: t`メイン画像上のキャッチコピー` }, { slot: "leadHeading", label: t`紹介文の見出し` }, { slot: "leadText", label: t`メイン画像の下の紹介文` }] },
    {
      name: t`歩き方`,
      slots: [
        { slot: "rallyHeading", label: t`見出し` },
        { slot: "rallyLead", label: t`3番目の見出し` },
        { slot: "rallyText", label: t`3番目の説明` },
      ],
    },
    {
      name: t`コースと地図`,
      slots: [
        { slot: "routesHeading", label: t`コース一覧の見出し` },
        { slot: "mapHeading", label: t`地図の見出し` },
      ],
    },
    {
      name: t`葛城修験とは`,
      slots: [
        { slot: "storyHeading", label: t`見出し` },
        { slot: "storyText", label: t`説明` },
        { slot: "storyCaption", label: t`写真の説明` },
      ],
    },
    {
      name: t`その他の見出し`,
      slots: [
        { slot: "videoHeading", label: t`動画` },
        { slot: "officialHeading", label: t`公式サイト` },
        { slot: "tourismHeading", label: t`観光情報` },
        { slot: "startHeading", label: t`いちばん下（新規登録の上）` },
      ],
    },
    {
      name: t`出かける前に`,
      slots: [
        { slot: "beforeHeading", label: t`見出し` },
        { slot: "before1", label: t`1つ目` },
        { slot: "before2", label: t`2つ目` },
        { slot: "before3", label: t`3つ目` },
        { slot: "beforeNotice", label: t`下の注意書き` },
      ],
    },
  ];
  // Named after the chapters they show in (the old pinned scene's 稜線 / 経塚 steps meant nothing to an editor; 2026-12-10, user).
  const photoLabel: Record<HomePhotoSlot, string> = { photoRidge: t`葛城修験とは`, photoRally: t`歩き方` };
  // The boxes start filled with the words the site shows now (the app's own where nothing was written), so an editor sees what each
  // box is and its original. What is typed is kept here as typed; the body stores only words that differ from the app's own, so
  // a box left as it was keeps following the app, and a cleared box shows the original again after a save.
  const [typed, setTyped] = useState<Partial<Record<HomeSlot, string>>>({});
  const shown = (slot: HomeSlot) => typed[slot] ?? text[slot] ?? (builtIn ? builtIn[slot] : "");
  const change = (slot: HomeSlot, value: string) => {
    setTyped((cur) => ({ ...cur, [slot]: value }));
    edit(slot, builtIn && value === builtIn[slot] ? "" : value);
  };
  const edit = (slot: HomeSlot | HomePhotoSlot, value: string) => {
    const next = { ...text };
    if (value === "") delete next[slot];
    else next[slot] = value;
    onBody(writeHomeText(next));
  };

  return (
    <Section title={title}>
      {groups.map((group) => (
        <fieldset key={group.name} className="flex flex-col gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0">
          <legend className="text-lg font-bold">{group.name}</legend>
          {group.slots.map(({ slot, label }) => {
            const id = `home-${lang}-${slot}`;
            const hint = builtIn ? builtIn[slot] : undefined;
            return (
              <Field key={slot} label={label} htmlFor={id}>
                {LONG.includes(slot) ? (
                  <TextArea id={id} lang={lang} rows={4} maxLength={1000} value={shown(slot as HomeSlot)} onChange={(v) => change(slot as HomeSlot, v)} placeholder={hint} />
                ) : (
                  <TextInput id={id} lang={lang} value={shown(slot)} onChange={(v) => change(slot, v)} maxLength={200} placeholder={hint} />
                )}
              </Field>
            );
          })}
        </fieldset>
      ))}
      {/* The picture panel a desktop shows beside the story's chapters; the sea is the banner photos. Empty: a course's photo is used. */}
      <fieldset className="flex flex-col gap-3 border-t border-line pt-3">
        <legend className="text-lg font-bold">{t`PC表示用の写真`}</legend>
        <p className="text-base text-muted">{t`未設定の場合はコースの写真が使用されます。日本語欄に設定した写真は英語画面にも共通で使用されます。`}</p>
        {HOME_PHOTO_SLOTS.map((slot) => {
          const id = `home-${lang}-${slot}`;
          return (
            <Field key={slot} label={photoLabel[slot]} htmlFor={id}>
              <PhotoField id={id} url={text[slot] ?? ""} onChange={(url) => edit(slot, url)} />
            </Field>
          );
        })}
      </fieldset>
    </Section>
  );
}
