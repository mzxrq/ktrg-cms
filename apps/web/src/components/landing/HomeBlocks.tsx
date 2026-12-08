import Link from "next/link";
import { PostLinkRow } from "@/components/landing/BlogCard";
import { Chapter, type Ground } from "@/components/landing/Chapter";
import { RichText } from "@/components/RichText";
import { buttonStyle } from "@/components/button";
import { chosenItems, type HomeSection } from "@/lib/home-layout";
import type { PostLink } from "@/lib/post-link";

// The sections an admin added to the home page (管理 > ページ > ホーム): words, a photo with a link, chosen posts. Each is one
// chapter on its own ground, like the page's own. Only what the visitor may see arrives here: `links` holds published posts
// and pages only, so a draft that was chosen is simply not drawn.

type Of<K extends HomeSection["kind"]> = Extract<HomeSection, { kind: K }>;

const isPath = (url: string) => url.startsWith("/");

export function HomeBlock({ section, ground, flow, locale, links }: { section: HomeSection; ground: Ground; flow: boolean; locale: string; links: PostLink[] }) {
  if (section.kind === "text") return <TextBlock s={section} ground={ground} flow={flow} locale={locale} />;
  if (section.kind === "photo") return <PhotoBlock s={section} ground={ground} locale={locale} />;
  if (section.kind === "posts") return <PostsBlock s={section} ground={ground} locale={locale} links={links} />;
  return null;
}

function TextBlock({ s, ground, flow, locale }: { s: Of<"text">; ground: Ground; flow: boolean; locale: string }) {
  if (s.heading.trim() === "" && s.body.trim() === "") return null;
  return (
    <Chapter horizontal={flow} ground={ground} heading={s.heading} id={`${s.id}-title`}>
      <div className="whitespace-pre-line text-lg leading-8">
        <RichText text={s.body} lang={locale} />
      </div>
    </Chapter>
  );
}

function PhotoBlock({ s, ground, locale }: { s: Of<"photo">; ground: Ground; locale: string }) {
  if (s.photoUrl === "") return null;
  const link =
    s.url !== "" ? (
      isPath(s.url) ? (
        <Link href={s.url} className={buttonStyle("secondary", "lg", "flex w-fit")}>
          {s.buttonText}
        </Link>
      ) : (
        <a href={s.url} target="_blank" rel="noopener noreferrer" className={buttonStyle("secondary", "lg", "flex w-fit")}>
          {s.buttonText}
        </a>
      )
    ) : null;
  return (
    <section data-ground className={`${ground} @container py-16 @[42rem]:py-24`}>
      <figure data-reveal className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 @[42rem]:px-10">
        {/* eslint-disable-next-line @next/next/no-img-element -- an admin's own photo from the library, any size */}
        <img src={s.photoUrl} alt={s.caption} loading="lazy" className="h-auto w-full rounded-lg object-cover" />
        {s.caption !== "" ? (
          <figcaption lang={locale} className="text-lg">
            {s.caption}
          </figcaption>
        ) : null}
        {link}
      </figure>
    </section>
  );
}

function PostsBlock({ s, ground, locale, links }: { s: Of<"posts">; ground: Ground; locale: string; links: PostLink[] }) {
  const shown = chosenItems(s.postIds, links);
  if (shown.length === 0) return null;
  return (
    <section data-ground className={`${ground} @container py-12`}>
      <ul data-reveal className="mx-auto w-full max-w-5xl divide-y divide-line/30 px-5 @[42rem]:px-10">
        {shown.map((l) => (
          <PostLinkRow key={l.id} href={l.href} titleJa={l.titleJa} titleEn={l.titleEn} publishedOn={l.publishedOn} locale={locale} />
        ))}
      </ul>
    </section>
  );
}
