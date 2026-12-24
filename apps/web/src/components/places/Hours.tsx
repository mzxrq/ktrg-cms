import { hoursLines } from "@/lib/places";

/** Opening hours as typed: one line for each set of days. */
export function Hours({ text }: { text: string }) {
  return hoursLines(text).map((line, i) => (
    <span key={i} className="block">
      {line}
    </span>
  ));
}
