import { RoutePhoto } from "@/components/RoutePhoto";
import { placePicture } from "@/lib/place-icons";
import type { PlaceCategory } from "@/lib/places";

/** A place's photo, or until it has one the drawn picture of what it is, on white as the pictures are drawn for it. */
export function PlaceThumb({ place }: { place: { category: PlaceCategory; icon?: string | null; photoUrl: string | null } }) {
  return (
    <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-white shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]" aria-hidden="true">
      {place.photoUrl ? (
        <RoutePhoto src={place.photoUrl} alt="" />
      ) : (
        <svg viewBox="0 0 24 24" className="size-11" focusable="false" dangerouslySetInnerHTML={{ __html: placePicture(place.category, place.icon) }} />
      )}
    </span>
  );
}
