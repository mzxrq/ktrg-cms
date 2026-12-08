// A published post or made page as a link row, for the posts an admin chose for the home page. Built only from the public lists
// (published posts, published pages), so a draft is never among them.

export interface PostLink {
  id: string;
  href: string;
  titleJa: string;
  titleEn: string | null;
  /** The day a post is dated; null for a page. */
  publishedOn: string | null;
}

export function postLinks(
  posts: readonly { id: string; titleJa: string; titleEn: string | null; publishedOn: string }[],
  pages: readonly { id?: string; slug: string; titleJa: string; titleEn: string | null }[],
): PostLink[] {
  return [
    ...posts.map((p) => ({ id: p.id, href: `/blog/${p.id}`, titleJa: p.titleJa, titleEn: p.titleEn, publishedOn: p.publishedOn })),
    ...pages.flatMap((p) => (p.id ? [{ id: p.id, href: `/p/${p.slug}`, titleJa: p.titleJa, titleEn: p.titleEn, publishedOn: null }] : [])),
  ];
}
