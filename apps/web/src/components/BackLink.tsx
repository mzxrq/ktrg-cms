"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { backPath, goBack, pageKind, watchBack, type PageKind } from "@/lib/back";
import { ChevronLeftIcon } from "./icons";

const typing = (e: KeyboardEvent) => e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]") !== null;

/** Whether Shift is held, outside a text field (a capital letter is not a wish to go anywhere). */
function useShift() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Shift" && setHeld(e.type === "keydown" && !typing(e));
    const release = () => setHeld(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, []);
  return held;
}

function useBackNames(): Record<PageKind, string> {
  const { t } = useLingui();
  return {
    home: t`ホームに戻る`,
    map: t`マップに戻る`,
    courses: t`コース一覧に戻る`,
    course: t`コースに戻る`,
    access: t`行き方に戻る`,
    spot: t`スポットに戻る`,
    places: t`店舗・施設に戻る`,
    place: t`店舗・施設の詳細に戻る`,
    rallies: t`スタンプラリーに戻る`,
    rally: t`ラリーの詳細に戻る`,
    blog: t`ブログに戻る`,
    post: t`ブログの記事に戻る`,
    bookmarks: t`ブックマークに戻る`,
    profile: t`プロフィールに戻る`,
  };
}

/**
 * The way back on a desktop (a phone and a tablet have it in the top bar), to the page before, by its name. Only on
 * pages one goes into (a course, a place, an article), not on those the menu or the footer opens (2026-12-23, user). With Shift held, or
 * with no page before (opened from outside), it names and opens the page above, `href` and `children`.
 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useLingui();
  const router = useRouter();
  const names = useBackNames();
  const from = useSyncExternalStore(watchBack, backPath, () => null);
  const back = from !== null;
  const kind = from ? pageKind(from) : null;
  const shift = useShift();
  const onClick = (e: MouseEvent) => {
    // Ctrl, Cmd or the middle button: a new tab with the page above, as with any link.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Shift on a link would open a window.
    if (e.shiftKey) router.push(href);
    else if (!goBack()) return;
    e.preventDefault();
  };
  return (
    <Link
      href={href}
      onClick={onClick}
      title={back ? t`Shiftキーを押しながらクリックすると、上の階層のページに移動します。` : undefined}
      className="back-link tap-target inline-flex items-center gap-1 text-lg font-bold text-accent underline underline-offset-4"
    >
      <ChevronLeftIcon />
      {back && !shift ? (kind ? names[kind] : t`前のページに戻る`) : children}
    </Link>
  );
}
