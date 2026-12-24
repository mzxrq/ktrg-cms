import Link from "next/link";
import { ChevronIcon } from "@/components/icons";
import type { Faq } from "@/lib/help-content";
import { Body } from "./PageViews";

/** A way onward at the end of a text on the guide and the FAQ. */
export const textLink = "tap-target inline-flex w-fit items-center gap-1 text-lg font-bold text-accent underline underline-offset-4";

/** Questions between lines, each opening to its answer (a native <details>: keyboard and no scripts). The guide and the FAQ share it. */
export function FaqRows({ faqs }: { faqs: readonly Faq[] }) {
  return (
    <ul className="divide-y divide-line/60 border-y border-line/60">
      {faqs.map((f, i) => (
        <li key={i}>
          <details className="group">
            <summary className="tap-target flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 text-xl font-bold leading-snug [&::-webkit-details-marker]:hidden">
              {f.question}
              <span className="shrink-0 rotate-90 transition-transform group-open:-rotate-90">
                <ChevronIcon />
              </span>
            </summary>
            <div className="flex max-w-prose flex-col gap-1.5 pb-5">
              <div className="whitespace-pre-line text-lg leading-8">
                <Body text={f.answer} />
              </div>
              {f.link ? (
                <Link href={f.link.href} className={textLink}>
                  {f.link.label}
                  <ChevronIcon />
                </Link>
              ) : null}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
