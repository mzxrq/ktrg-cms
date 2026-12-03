import { Trans } from "@lingui/react/macro";

/**
 * On a course only admins can see (a test course on the live site), so an admin never takes it for a public one. Visitors are
 * never sent such a course, so they never see this. The same words as the switch in the course editor.
 */
export function AdminOnlyBadge() {
  return (
    <span className="inline-block rounded-full border-2 border-accent px-2 text-base font-bold leading-snug text-accent">
      <Trans>管理者だけに表示</Trans>
    </span>
  );
}
