"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { useUnsavedGuard } from "./useUnsavedGuard";
import { useErrorMessages } from "@/components/useErrorMessages";
import { api } from "@/lib/api";
import { outcome } from "@/lib/admin/admin-client";
import { nameChanges, sameOrder } from "@/lib/admin/rally-edit";
import type { AdminRally } from "@/lib/admin/types";
import { Chip } from "./Chip";
import { MultilingualField, Section } from "./fields";
import { RallyMemberPicker, type RallyCandidates } from "./RallyMemberPicker";
import { confirmDialog } from "@/components/ConfirmDialog";
import { showToast } from "@/lib/admin/toast";


// One rally: its names, whether visitors see it, what is in it (places or courses, by its type), and deleting it.
// Every save sends the updatedAt it loaded, so nobody overwrites a newer save; the members are saved in one go.
export function RallyEditor({
  initial,
  memberIds,
  joinedIds = [],
  candidates,
  otherCandidates,
  routeNames,
  locale,
}: {
  initial: AdminRally;
  memberIds: string[];
  /** Places (of a rally of places) that share the number of the place before them. */
  joinedIds?: string[];
  candidates: RallyCandidates;
  /** What the other kind of rally could hold: offered when the way it is made is changed. */
  otherCandidates: RallyCandidates;
  routeNames: Record<string, string>;
  locale: string;
}) {
  const { t } = useLingui();
  const messages = useErrorMessages();
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [names, setNames] = useState({ nameJa: initial.nameJa, nameEn: initial.nameEn ?? "", translations: initial.translations ?? {} });
  const [savedIds, setSavedIds] = useState(memberIds);
  const [ids, setIds] = useState(memberIds);
  const [savedJoined, setSavedJoined] = useState(joinedIds);
  const [joinedAll, setJoined] = useState(joinedIds);
  // Only a place still in the list, and not the first, can share the number above it.
  const joined = joinedAll.filter((id) => ids.indexOf(id) > 0);
  const [busy, setBusy] = useState(false);
  const [cands, setCands] = useState({ mine: candidates, other: otherCandidates });
  const [switching, setSwitching] = useState(false);
  const [newIds, setNewIds] = useState<string[]>([]);

  const changes = nameChanges(saved, names);
  const namesChanged = Object.keys(changes).length > 0;
  const membersChanged = !sameOrder(ids, savedIds) || !sameOrder([...joined].sort(), [...savedJoined].sort());
  useUnsavedGuard(namesChanged || membersChanged);
  const title = locale === "en" && saved.nameEn ? saved.nameEn : saved.nameJa;

  const one = () => api.admin.rallies({ id: saved.id });
  const start = () => {
    setBusy(true);
    showToast(null);
  };
  const finish = (res: { ok: true; rally: AdminRally } | { ok: false; key: keyof typeof messages }, text: string) => {
    setBusy(false);
    if (!res.ok) {
      showToast({ kind: "error", text: messages[res.key] });
      return null;
    }
    setSaved(res.rally);
    showToast({ kind: "ok", text });
    return res.rally;
  };
  const asResult = (res: { ok: true; data: { rally: AdminRally } } | { ok: false; key: keyof typeof messages }) =>
    res.ok ? { ok: true as const, rally: res.data.rally } : res;

  async function saveNames() {
    start();
    const rally = finish(asResult(await outcome(one().patch({ updatedAt: saved.updatedAt, ...changes }))), t`保存しました。`);
    if (rally) setNames({ nameJa: rally.nameJa, nameEn: rally.nameEn ?? "", translations: rally.translations ?? {} });
  }

  async function setPublished(published: boolean) {
    start();
    finish(asResult(await outcome(one().patch({ updatedAt: saved.updatedAt, published }))), published ? t`公開しました。` : t`非公開にしました。`);
  }

  async function saveMembers() {
    start();
    const res =
      saved.kind === "places"
        ? await outcome(one().places.put({ updatedAt: saved.updatedAt, spotIds: ids, joined }))
        : await outcome(one().courses.put({ updatedAt: saved.updatedAt, routeIds: ids }));
    if (finish(asResult(res), t`ラリーの構成内容を保存しました。`)) {
      setSavedIds(ids);
      setSavedJoined(joined);
      setJoined(joined);
    }
  }

  /** The other way of making it: the old members go, the ticked ones come in, in one step. Visitors' finishes stay. */
  async function changeKind() {
    const to = cands.other.kind;
    const unfinished = saved.completionCount > 0 ? t`達成した ${saved.completionCount} 人の記録は残ります。` : "";
    if (!(await confirmDialog({ title: t`構成方法を変更しますか？`, body: t`構成方法を変更します。現在の内容は解除され、選択した項目に置き換わります。${unfinished}よろしいですか？`, yes: t`変更` }))) return;
    start();
    const res = await outcome(one().kind.put({ updatedAt: saved.updatedAt, kind: to, ...(to === "places" ? { spotIds: newIds } : { routeIds: newIds }) }));
    if (finish(asResult(res), t`構成方法を変更しました。`)) {
      setCands({ mine: cands.other, other: cands.mine });
      setSavedIds(newIds);
      setIds(newIds);
      setSavedJoined([]);
      setJoined([]);
      setNewIds([]);
      setSwitching(false);
    }
  }

  async function remove() {
    const warning = saved.completionCount > 0 ? t`このラリーを削除します。達成済みの${saved.completionCount}人の達成記録も削除されます（獲得したスタンプは残ります）。よろしいですか？` : t`このラリーを削除します。よろしいですか？`;
    if (!(await confirmDialog({ title: t`削除しますか？`, body: warning, yes: t`削除する` }))) return;
    setBusy(true);
    const res = await outcome(one().delete());
    setBusy(false);
    if (!res.ok) return showToast({ kind: "error", text: messages[res.key] });
    router.push(`/admin/rallies`);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* The same title bar as the route editor: the name, the state, and the one button that matters, always in reach. */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-3 lg:-mx-8 lg:px-8">
        <h1 className="order-last min-w-0 basis-full break-words text-2xl font-bold lg:order-none lg:basis-0 lg:flex-1">{title}</h1>
        <Chip tone={saved.published ? "good" : "neutral"}>{saved.published ? t`公開中` : t`下書き`}</Chip>
        <button
          type="button"
          onClick={() => setPublished(!saved.published)}
          disabled={busy || namesChanged || membersChanged || (!saved.published && saved.memberCount === 0)}
          className={`tap-target rounded-full px-8 text-xl font-bold disabled:opacity-40 ${saved.published ? "border border-line bg-paper text-ink" : "bg-ink text-paper"}`}
        >
          {saved.published ? t`非公開にする` : t`公開する`}
        </button>
      </div>
      <p className="text-lg text-muted">
        {saved.kind === "places" ? t`経由地構成のラリー：選択した経由地のスタンプをすべて獲得すると達成。` : t`コース構成のラリー：選択したコースをすべて完了すると達成。`}
        {" ・ "}
        {t`達成者 ${saved.completionCount}人`}
      </p>
      {namesChanged || membersChanged ? <p className="text-base text-muted">{t`未保存の変更があります。先に保存してから公開状態を切り替えてください。`}</p> : null}


      <Section title={t`名前`}>
        <MultilingualField
          id="rally-name"
          label={t`ラリー名`}
          field="name"
          ja={names.nameJa}
          en={names.nameEn}
          translations={names.translations}
          onJa={(v) => setNames((n) => ({ ...n, nameJa: v }))}
          onEn={(v) => setNames((n) => ({ ...n, nameEn: v }))}
          onTranslations={(v) => setNames((n) => ({ ...n, translations: v }))}
          required
          invalid={names.nameJa.trim() === ""}
        />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={saveNames} disabled={busy || !namesChanged || names.nameJa.trim() === ""} className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper disabled:opacity-50">
            {t`名前を保存`}
          </button>
        </div>
      </Section>

      <Section title={saved.kind === "places" ? t`ラリーに含まれる経由地` : t`ラリーに含まれるコース`}>
        <RallyMemberPicker
          candidates={cands.mine}
          selected={ids}
          onChange={setIds}
          joined={cands.mine.kind === "places" ? joined : undefined}
          onJoinedChange={setJoined}
          routeNames={routeNames}
          locale={locale}
          disabled={busy}
        />
        <button type="button" onClick={saveMembers} disabled={busy || !membersChanged} className="tap-target w-fit rounded-full bg-ink px-6 text-lg font-bold text-paper disabled:opacity-50">
          {t`構成内容を保存`}
        </button>
        <p className="text-base text-muted">{t`下書きの経由地は、公開されるまで集計に含まれません。スタンプの記録への影響はありません。`}</p>
      </Section>

      <Section title={t`構成方法`}>
        <p className="text-base">{saved.kind === "places" ? t`現在の構成：「経由地で構成」` : t`現在の構成：「コースで構成」`}</p>
        {switching ? (
          <div className="flex flex-col gap-4">
            <p className="text-base text-muted">
              {cands.other.kind === "course"
                ? t`「コースで構成」に変更します。選択したコースをすべて完了すると達成になります。現在の経由地設定は解除されるため、含めるコースを選択してください。`
                : t`「経由地で構成」に変更します。選択した経由地のスタンプをすべて獲得すると達成になります。現在のコース設定は解除されるため、含める経由地を選択してください。`}
            </p>
            <RallyMemberPicker candidates={cands.other} selected={newIds} onChange={setNewIds} routeNames={routeNames} locale={locale} disabled={busy} />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={changeKind}
                disabled={busy || namesChanged || membersChanged || (saved.published && newIds.length === 0)}
                className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper disabled:opacity-50"
              >
                {t`構成方法を変更`}
              </button>
              <button type="button" onClick={() => { setSwitching(false); setNewIds([]); }} disabled={busy} className="tap-target rounded-full border border-line px-6 text-lg font-bold disabled:opacity-50">
                {t`やめる`}
              </button>
            </div>
            {namesChanged || membersChanged ? <p className="text-base text-muted">{t`未保存の変更があります。先に保存してください。`}</p> : null}
            {saved.published && newIds.length === 0 ? <p className="text-base text-muted">{t`公開中のラリーは空にできません。1つ以上選択してください。`}</p> : null}
          </div>
        ) : (
          <button type="button" onClick={() => setSwitching(true)} disabled={busy} className="tap-target w-fit rounded-full border border-line px-6 text-lg font-bold disabled:opacity-50">
            {t`構成方法を変更…`}
          </button>
        )}
        <p className="text-base text-muted">{t`達成した人の記録は残ります。スタンプは変わりません。`}</p>
      </Section>

      <Section title={t`削除`}>
        <p className="text-base">{t`ラリーを削除しても、スタンプとコースの達成記録は残ります。削除されるのはこのラリーの達成記録のみです。`}</p>
        <button type="button" onClick={remove} disabled={busy} className="tap-target w-fit rounded-full border-2 border-danger px-6 text-lg font-bold text-danger disabled:opacity-50">
          {t`このラリーを削除`}
        </button>
      </Section>
    </div>
  );
}
