import { useLingui } from "@lingui/react/macro";
import { walkTime } from "@/lib/rally-journey";

/** Minutes as words: 約1時間30分. */
export function useAboutTime(): (minutes: number) => string {
  const { t } = useLingui();
  return (minutes) => {
    const { hours: h, minutes: m } = walkTime(minutes);
    return h > 0 && m > 0 ? t`約${h}時間${m}分` : h > 0 ? t`約${h}時間` : t`約${m}分`;
  };
}
