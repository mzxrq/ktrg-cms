"use client";

import { useLingui } from "@lingui/react/macro";
import { useAgeRangeNames, useGenderNames } from "@/components/auth/AboutYou";
import { useOriginNames } from "@/components/auth/authUi";
import { placeName } from "@/lib/origin-places";
import { Avatar } from "@/components/blog/Avatar";
import { formatPublicId, type AgeRange, type Gender, type Origin } from "@/lib/auth-flow";

export interface ProfileCardProps {
  publicId: string | null;
  /** When a requested deletion will happen (ISO time); null with no request. */
  deletionDueAt: string | null;
  locale: string;
  name: string | null;
  /** Their photo (staff set one for the blog byline); without it the first letter of the name. */
  avatarUrl?: string | null;
  origin: Origin | null;
  originPlace?: string | null;
  ageRange: AgeRange | null;
  gender: Gender | null;
  /** A smaller card (the menu's). */
  readOnly?: boolean;
  /** The account's email, shown on the profile page; passkey-only accounts have none. */
  email?: string | null;
}

/**
 * Who is signed in, as a card: the name, the email and their ID. What they said about themselves is in the list under it
 * (ProfileSettings), so only the menu's small version (`readOnly`), which has no list, shows it here.
 */
export function ProfileCard({ publicId, name, avatarUrl = null, origin, originPlace = null, ageRange, gender, email, readOnly = false }: ProfileCardProps) {
  const { t, i18n } = useLingui();
  const originNames = useOriginNames();
  const ageNames = useAgeRangeNames();
  const genderNames = useGenderNames();

  return (
    <section aria-label={t`プロフィール`} className={`mx-4 flex items-center rounded-lg bg-surface ${readOnly ? "gap-3 p-3" : "pattern-shippo gap-4 p-5"}`}>
      <Avatar src={avatarUrl} name={name} size={readOnly ? 40 : 56} />
      <div className="min-w-0 flex-1">
        <p className={`break-words font-bold leading-snug ${readOnly ? "text-lg" : "text-xl"}`}>{name ?? t`お名前は未設定です`}</p>
        {readOnly ? <p className="text-base text-muted">{(originPlace && placeName(originPlace, i18n.locale)) || (origin ? originNames[origin] : t`お住まいは未設定です`)}</p> : null}
        {readOnly && (ageRange || gender) ? (
          <p className="text-base text-muted">
            {ageRange ? ageNames[ageRange] : null}
            {ageRange && gender ? "　" : null}
            {gender ? genderNames[gender] : null}
          </p>
        ) : null}
        {!readOnly && email ? <p className="break-all text-base text-muted">{email}</p> : null}
        {publicId ? <p className={`text-muted ${readOnly ? "text-base" : "mt-1 text-base"}`}>{t`ID: ${formatPublicId(publicId)}`}</p> : null}
      </div>
    </section>
  );
}
