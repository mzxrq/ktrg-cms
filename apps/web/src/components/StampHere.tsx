"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { confirmDialog } from "@/components/ConfirmDialog";
import { canQueue, getOutbox } from "@/lib/stamp-outbox";
import { locationAlreadyAllowed, mockPosition, mockStamp, readPosition, requestStamp } from "@/lib/stamp-client";
import { distanceParts, type Problem, type StampMock, type AlsoName } from "@/lib/stamp-flow";
import { buzz, playThud, unlockAudio } from "@/lib/stamp-feel";
import { announceProgress, type StampProgress } from "@/lib/stamp-progress";
import { track } from "@/lib/track";
import { LoadingOverlay } from "./LoadingOverlay";
import { StampFace } from "./StampFace";
import { AlsoSeals, alsoSealsMs } from "./AlsoSeals";
import { useLiveStatus } from "./useLiveStatus";
import { useStampMessages } from "./useStampMessages";
import { buttonStyle } from "@/components/button";

// The "stamp here" button of a spot page (WBS 3.3.1). One tap: explain why the position is needed (before the
// browser asks), read ONE position, send it, and show the answer in plain words. The server decides; every way it
// can go wrong has its own sentence and a way to try again. The position is sent once and never kept.

type Phase =
  | { name: "idle" }
  | { name: "explain" }
  | { name: "locating" }
  | { name: "sending" }
  | { name: "done"; already: boolean; also: AlsoName[]; atPlace: boolean }
  | { name: "queued" }
  | { name: "problem"; problem: Problem; distanceM?: number };

const button = buttonStyle("action", "lg", "flex w-full shadow-lg");
const quietButton = buttonStyle("secondary", "lg", "flex w-full");
/** How long the stamp-press moment lasts (.stamp-press in globals.css). */
const STAMP_PRESS_MS = 1700;
// How long the big seal of the press holds before it fades (StampProgressPopup opens then, too).
const PRESS_HOLD_MS = 1400;
/** How long the "sent later" words stay before navigation moves on; the waiting count stays on screen after that. */
const QUEUED_READ_MS = 4000;

export function StampHere({
  spotId,
  statusSpotId,
  status: shownStatus,
  alreadyStamped,
  stampImage,
  loginHref,
  mock,
  inSheet = false,
  aside,
  progress,
  onStamped,
  alsoHere,
}: {
  spotId: string;
  /** The other places one press here also stamps (遥拝 links): the visitor is asked first whether to take them too. */
  alsoHere?: readonly { nameJa: string; nameEn: string | null }[];
  /** The spot whose status decides the stamp, when it is not this one (遥拝, 閉鎖時のスタンプ地点): `status` is that spot's. */
  statusSpotId?: string;
  status: "open" | "caution" | "closed" | "info";
  /** The visitor already holds this stamp (before this visit). */
  alreadyStamped: boolean;
  /** The place's own stamp picture, shown in the "stamped" message. */
  stampImage?: string | null;
  loginHref: string;
  /** Development only: pretend answers, see stamp-client.ts. Never set in production. */
  mock?: StampMock;
  /** Shown inside the home map's bottom sheet: it sticks to the bottom of the sheet, not above the tab bar. */
  inSheet?: boolean;
  /** A smaller button beside the stamp button (navigation's "later"); gone once the stamp is pressed. */
  aside?: ReactNode;
  /** Where the rally stood before this stamp: lets the popup show the ring filling. Left out when the screen does not know. */
  progress?: Omit<StampProgress, "after">;
  /** Called once the stamp is given, or is waiting on the phone with no signal, and the moment has played; navigation moves on to the next stop. */
  onStamped?: (alsoIds?: string[]) => void;
}) {
  const { t, i18n } = useLingui();
  const router = useRouter();
  // A page left open learns of a closure without being reloaded.
  const status = useLiveStatus(statusSpotId ?? spotId, shownStatus);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = phase.name === "locating" || phase.name === "sending";
  // Which press is current: "やめる" while finding the position bumps it, so a reading that arrives later is ignored.
  const attempt = useRef(0);
  // The answer to "take the other stamps too?", kept for the press after the location explanation.
  const aloneRef = useRef(false);

  // The explanation is a native modal dialog: focus is trapped in it and Escape closes it.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (phase.name === "explain" && !el.open) el.showModal();
    if (phase.name !== "explain" && el.open) el.close();
  }, [phase.name]);

  async function start(alone = false) {
    unlockAudio();
    const mine = ++attempt.current;
    setPhase({ name: "locating" });
    const position = mock ? await mockPosition(mock) : await readPosition();
    if (attempt.current !== mine) return; // cancelled while finding the position
    if (!position.ok) {
      setPhase({ name: "problem", problem: position.reason });
      return;
    }
    setPhase({ name: "sending" });
    const result = mock ? await mockStamp(mock) : await requestStamp(spotId, position.reading, undefined, alone);
    if (result.ok) {
      setPhase({ name: "done", already: result.already, also: result.also ?? [], atPlace: result.atPlace === true });
      if (!result.already) {
        playThud();
        buzz();
      }
      track("stamp", { already: result.already, finishedCourse: (result.finished?.routeIds.length ?? 0) > 0 });
      window.dispatchEvent(new Event("ktrg:stamped")); // the sign-up reminder for a visitor with no account listens
      // Extra seals (遥拝) land one after another once the press is done; the progress popup and moving on wait for them.
      const alsoMs = result.already ? 0 : alsoSealsMs(result.also?.length ?? 0);
      if (!result.already && progress) window.setTimeout(() => announceProgress({ ...progress, after: progress.before + 1 }), alsoMs);
      // Moving on takes this button off the screen, and the press with it: the press plays first.
      window.setTimeout(() => onStamped?.(result.alsoIds), result.already ? 0 : STAMP_PRESS_MS + alsoMs);
      router.refresh();
    } else if (result.failure === "network" && !mock && !canQueue(position.reading)) {
      // No signal and a rough reading: it would be refused when sent, so say so now, while the walker can still move.
      setPhase({ name: "problem", problem: "low_accuracy" });
    } else if (result.failure === "network" && !mock && (await getOutbox().enqueue(spotId, position.reading, progress))) {
      // No signal: the stamp waits on this phone and is sent when the app is online (the server still decides then).
      setPhase({ name: "queued" });
      window.setTimeout(() => onStamped?.(), QUEUED_READ_MS);
    } else {
      setPhase({ name: "problem", problem: result.failure, distanceM: result.distanceM });
    }
  }

  async function press() {
    // Other stamps come with this press (遥拝): asked first, and "no" (also Esc) takes only this one (2026-12-03, user).
    const others = alsoHere ?? [];
    const alone =
      others.length > 0 && !alreadyStamped
        ? !(await confirmDialog({
            title: t`一緒に獲得しますか？`,
            body: t`この地点で獲得できる他のスタンプ：${others.map((o) => (i18n.locale === "ja" ? o.nameJa : (o.nameEn ?? o.nameJa))).join(i18n.locale === "ja" ? "、" : ", ")}`,
            yes: t`一緒に獲得する`,
            no: t`このスタンプだけ`,
          }))
        : false;
    aloneRef.current = alone;
    // Explain why the position is needed before the browser's own prompt; skip it once location is allowed.
    if (mock || (await locationAlreadyAllowed())) void start(alone);
    else setPhase({ name: "explain" });
  }

  const messages = useStampMessages();

  const wrapper = inSheet ? "sticky bottom-[var(--tab-room)] z-10 flex flex-col gap-2 bg-paper/95 py-2" : "sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 px-4 md:bottom-6";

  if (phase.name === "done") {
    return (
      <div className={wrapper}>
        {phase.already ? null : <StampPress image={stampImage} />}
        <div role="status" className="flex flex-col gap-3 rounded-lg bg-surface py-4 shadow-lg">
          <div className="flex items-center gap-4 px-4">
            <StampFace state="stamped" number={1} image={stampImage} rough className="stamp-land h-16 w-16 shrink-0" />
            <div>
              <p className="text-xl font-bold leading-snug">{phase.already ? t`このスタンプは獲得済みです。` : t`スタンプを押しました！`}</p>
              {/* A hidden bonus: the map only shows the 遥拝 waypoint, so reaching the place itself earns a cheer (2026-12-03, user). */}
              {phase.atPlace && !phase.already ? <p className="text-lg leading-snug">{t`すごい！勇敢な行者ですね！`}</p> : null}
            </div>
          </div>
          <AlsoSeals also={phase.also} startMs={phase.already ? 0 : PRESS_HOLD_MS} />
        </div>
      </div>
    );
  }
  if (phase.name === "queued") {
    return (
      <div className={wrapper}>
        <div role="status" className="flex flex-col gap-1 rounded-lg bg-surface p-4 shadow-lg">
          <p className="text-xl font-bold leading-snug">{t`通信できないため、あとで自動送信します。`}</p>
          <p className="text-base leading-snug">{t`電波が回復すると自動で送信されます。送信時に確認を行うため、スポットが閉鎖中になっている場合などは獲得できないことがあります。`}</p>
        </div>
      </div>
    );
  }
  // Already held before this visit: the page itself says so; there is nothing to press.
  if (alreadyStamped) return null;

  const distance = phase.name === "problem" && phase.problem === "too_far" && phase.distanceM !== undefined ? distanceParts(phase.distanceM) : null;
  const numberFormat = new Intl.NumberFormat(i18n.locale === "ja" ? "ja-JP" : "en-US", { maximumFractionDigits: 1 });
  const km = distance ? numberFormat.format(distance.value) : "";
  const m = distance ? numberFormat.format(distance.value) : "";

  return (
    <div className={wrapper}>
      {/* Finding the position can take a while under trees: the screen dims and says so. Sending is short and the server
          decides it, so it has no way out. */}
      {phase.name === "locating" ? (
        <LoadingOverlay
          label={t`現在地を取得中…`}
          onCancel={() => {
            attempt.current++;
            setPhase({ name: "idle" });
          }}
        />
      ) : phase.name === "sending" ? (
        <LoadingOverlay label={t`スタンプを押しています…`} />
      ) : null}
      {phase.name === "problem" ? (
        <div role="alert" className="flex flex-col gap-1 rounded-lg border-2 border-caution bg-paper px-4 py-3 text-lg leading-7 shadow-lg">
          <p className="font-bold">{messages[phase.problem]}</p>
          {distance ? (
            <p className="tabular-nums">{distance.unit === "km" ? t`現在地から約${km}km` : t`現在地から約${m}m`}</p>
          ) : null}
          {phase.problem === "login_needed" ? (
            <Link href={loginHref} className="tap-target mt-1 inline-flex items-center font-bold text-accent underline underline-offset-4">
              {t`ログインする`}
            </Link>
          ) : null}
        </div>
      ) : null}

      {status === "info" ? (
        <p className="rounded-xl bg-paper/95 px-3 py-1 text-center text-base text-muted">{t`このスポットにスタンプはありません。`}</p>
      ) : status === "closed" ? (
        <>
          <div className="flex gap-2">
            {aside}
            <button type="button" disabled className={`${button} min-w-0 flex-1 opacity-50`}>
              {t`スタンプを押す`}
            </button>
          </div>
          <p className="rounded-xl bg-paper/95 px-3 py-1 text-center text-base text-muted">{t`このスポットは現在閉鎖中です。`}</p>
        </>
      ) : (
        <div className="flex gap-2">
          {busy ? null : aside}
          <button type="button" disabled={busy} onClick={() => void press()} className={`${button} min-w-0 flex-1`} aria-live="polite">
            {phase.name === "locating"
              ? t`現在地を確認中…`
              : phase.name === "sending"
                ? t`スタンプを押しています…`
                : phase.name === "problem"
                  ? t`もう一度試す`
                  : t`スタンプを押す`}
          </button>
        </div>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="stamp-explain-title"
        onClose={() => setPhase((p) => (p.name === "explain" ? { name: "idle" } : p))}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-paper p-6 text-ink backdrop:bg-black/60"
      >
        <h2 id="stamp-explain-title" className="text-2xl font-bold">
          {t`現在地を確認します`}
        </h2>
        <p className="mt-3 text-lg leading-8">{t`スタンプスポットの付近にいるか確認するため、現在地を1回だけ取得します。`}</p>
        <p className="mt-2 text-lg leading-8">{t`位置情報は保存されません。記録されるのはスタンプの獲得履歴のみです。`}</p>
        <div className="mt-6 flex flex-col gap-3">
          <button type="button" onClick={() => void start(aloneRef.current)} className={button}>
            {t`現在地を確認してスタンプを押す`}
          </button>
          <button type="button" onClick={() => setPhase({ name: "idle" })} className={quietButton}>
            {t`キャンセル`}
          </button>
        </div>
      </dialog>
    </div>
  );
}

/**
 * The moment the stamp is pressed: a big seal drops onto the screen, the page gives one small thump, and an ink ring spreads
 * out. It is all CSS animation that ends invisible, so with "calm" on (animations off) nothing is drawn at all.
 */
function StampPress({ image }: { image?: string | null }) {
  return (
    <div aria-hidden="true" className="stamp-press pointer-events-none fixed inset-0 z-50 flex items-center justify-center opacity-0">
      <span className="stamp-press-ring absolute size-56 rounded-full border-8 border-shu" />
      <StampFace state="stamped" number={1} image={image} rough className="stamp-press-seal size-56 rounded-full! p-4" />
    </div>
  );
}
