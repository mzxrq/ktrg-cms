import Link from "next/link";
import { Trans } from "@lingui/react/macro";
import { Localized } from "@/components/Localized";
import { pickText } from "@/lib/pick-text";
import type { PostTag } from "@/lib/posts";

/** The blog's topics as buttons, すべて first; the one being shown is filled in. They wrap, so none is out of sight. */
export function TagChips({ tags, locale, current, label }: { tags: PostTag[]; locale: string; current?: string; label: string }) {
  if (tags.length === 0) return null;
  const chip = (on: boolean) =>
    `tap-target inline-flex items-center rounded-full border border-ink px-5 text-lg font-bold no-underline ${on ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-surface"}`;
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2.5">
        <li>
          <Link href="/blog" aria-current={current ? undefined : "page"} className={chip(!current)}>
            <Trans>すべて</Trans>
          </Link>
        </li>
        {tags.map((tag) => (
          <li key={tag.id}>
            <Link href={`/blog?tag=${tag.id}`} aria-current={tag.id === current ? "page" : undefined} className={chip(tag.id === current)}>
              <Localized value={pickText(locale, tag.nameJa, tag.nameEn)} tag={false} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
