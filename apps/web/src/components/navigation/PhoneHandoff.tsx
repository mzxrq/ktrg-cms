"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { encode } from "uqr";
import { buttonStyle } from "@/components/button";

/** The course's page as a QR code, to go on with on the phone that comes along on the walk. */
export function PhoneHandoff({ routeId, onHere, onClose }: { routeId: string; /** Navigate on this computer all the same (a laptop on the way, someone trying it out). */ onHere: () => void; onClose: () => void }) {
  const { t } = useLingui();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const { size, path } = useMemo(() => {
    const qr = encode(`${window.location.origin}/routes/${encodeURIComponent(routeId)}`, { border: 4 });
    return { size: qr.size, path: qr.data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : []))).join("") };
  }, [routeId]);
  return (
    <dialog ref={dialog} aria-labelledby="handoff-title" onClose={onClose} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-paper p-6 text-ink backdrop:bg-black/60">
      <h2 id="handoff-title" className="text-2xl font-bold leading-snug">
        {t`スマートフォンで開く`}
      </h2>
      <p className="mt-3 text-lg leading-8">{t`スマートフォンのカメラで読み取ると、このコースのページが開きます。`}</p>
      {/* Black on white in both themes: some cameras cannot read a light code on a dark ground. */}
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t`このコースのQRコード`} shapeRendering="crispEdges" className="mx-auto mt-4 w-full max-w-64 rounded-lg bg-white text-black">
        <path d={path} fill="currentColor" />
      </svg>
      <p className="mt-4 text-base leading-7 text-muted">{t`スタンプの記録を引き継ぐには、スマートフォンでも同じアカウントでログインしてください。`}</p>
      <div className="mt-5 flex flex-col gap-3">
        <button type="button" className={buttonStyle("primary", "lg", "flex w-full")} onClick={() => dialog.current?.close()}>
          {t`閉じる`}
        </button>
        <button
          type="button"
          className="tap-target text-lg font-bold underline underline-offset-4"
          onClick={() => {
            dialog.current?.close();
            onHere();
          }}
        >
          {t`このパソコンでナビを開始`}
        </button>
      </div>
    </dialog>
  );
}
