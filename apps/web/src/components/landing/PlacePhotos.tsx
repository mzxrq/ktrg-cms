import Link from "next/link";
import { CreditCaption } from "@/components/PhotoCredit";
import { Localized } from "@/components/Localized";
import { RoutePhoto } from "@/components/RoutePhoto";
import type { SpotListItem } from "@/lib/content";
import { pickText } from "@/lib/pick-text";

/** Three or five places as one block of photos, the first the largest; each opens its place. */
export function PlacePhotos({ places, locale, hrefFor = (id) => `/spots/${id}` }: { places: SpotListItem[]; locale: string; hrefFor?: (id: string) => string }) {
  if (places.length === 0) return null;
  const credits = [...new Set(places.flatMap((p) => p.photoCredit?.trim() || []))];
  return (
    <div data-reveal className="mx-auto w-full max-w-6xl px-2 @[42rem]:px-10">
      <ul className="grid grid-cols-2 gap-1.5 @[42rem]:grid-cols-4 @[42rem]:grid-rows-2">
        {places.map((p, i) => (
          <li key={p.id} className={i === 0 ? "col-span-2 aspect-[4/3] @[42rem]:row-span-2 @[42rem]:aspect-auto" : places.length === 3 ? "aspect-square @[42rem]:col-span-2 @[42rem]:aspect-[21/9]" : "aspect-square"}>
            <Link href={hrefFor(p.id)} className="group relative block size-full overflow-hidden rounded-lg">
              <RoutePhoto src={p.photoUrl ?? null} alt="" />
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-3 pb-2.5 pt-10 text-lg font-bold leading-snug text-white group-hover:underline">
                <Localized value={pickText(locale, p.nameJa, p.nameEn)} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-4 px-3 @[42rem]:px-0">
        {credits.map((c) => (
          <CreditCaption key={c} credit={c} />
        ))}
      </div>
    </div>
  );
}
