import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { ChevronIcon } from "@/components/icons";
import { bookHeading } from "@/components/StampBook";
import type { Faq, Help } from "@/lib/help-content";
import { FaqRows, textLink } from "./FaqRows";

/** The same form as in the privacy policy (lib/privacy-content.ts). */
const CONTACT_FORM = "https://ndr.co.jp/contact/";

const groupId = (i: number) => `group-${i + 1}`;

/** Frequently asked questions by situation, the ones met on the trail first, then where to ask. An editor's own FAQ has no groups: one plain list. */
export function FaqView({ help }: { help: Help }) {
  const { t } = useLingui();
  const groups: { title?: string; faqs: Faq[] }[] = [];
  for (const f of help.faqs) {
    if (f.group || groups.length === 0) groups.push({ title: f.group, faqs: [] });
    groups.at(-1)!.faqs.push(f);
  }
  const titled = groups.flatMap((g, i) => (g.title ? [{ id: groupId(i), label: g.title }] : []));
  return (
    <div className="flex flex-col gap-10 px-4 pt-2 wide:grid wide:grid-cols-[minmax(0,18.75rem)_minmax(0,1fr)] wide:grid-rows-[auto_1fr] wide:gap-x-10 wide:gap-y-6 wide:pt-0 desk:gap-x-16">
      <div className="flex flex-col gap-5">
        <h1 className="font-serif text-4xl font-bold leading-snug text-accent">{help.faqTitle}</h1>
        {titled.length > 1 ? (
          <nav aria-label={t`目次`} className="hidden wide:block">
            <ul className="divide-y divide-line/60 border-y border-line/60">
              {titled.map((g) => (
                <li key={g.id}>
                  <a href={`#${g.id}`} className="tap-target flex items-center justify-between gap-3 text-lg font-bold leading-snug no-underline">
                    {g.label}
                    <ChevronIcon />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-10 wide:col-start-2 wide:row-span-2 wide:row-start-1 wide:gap-12 wide:pt-1.5">
        {groups.map((g, i) => (
          <section key={i} id={groupId(i)} className="flex scroll-mt-20 flex-col gap-3.5 wide:scroll-mt-4">
            {g.title ? <h2 className={bookHeading}>{g.title}</h2> : null}
            <FaqRows faqs={g.faqs} />
          </section>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
          <h2 className="font-serif text-xl font-bold text-accent">
            <Trans>解決しないときは</Trans>
          </h2>
          <p className="text-lg leading-8">
            <Trans>お問い合わせください。アカウントをお持ちの方は、プロフィールのID（8桁の数字）をお知らせいただくとスムーズです。</Trans>
          </p>
          <a href={CONTACT_FORM} target="_blank" rel="noopener noreferrer" className={buttonStyle("secondary", "lg", "flex w-full")}>
            <Trans>お問い合わせフォーム</Trans>
          </a>
        </section>
        <Link href="/guide" className={textLink}>
          <Trans>ガイドを見る</Trans>
          <ChevronIcon />
        </Link>
      </div>
    </div>
  );
}
