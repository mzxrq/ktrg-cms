"use client";

import dynamic from "next/dynamic";
import { useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { useLingui } from "@lingui/react/macro";
import { buttonStyle } from "@/components/button";
import { StampHere } from "./StampHere";
import { useComputer } from "./useComputer";

const PhoneHandoff = dynamic(() => import("./navigation/PhoneHandoff").then((m) => m.PhoneHandoff), { ssr: false });

/**
 * The stamp button of a stop's page. A stamp is pressed at the place, so a computer offers to open the page on the phone
 * instead, in the page's own flow (`slot`, under the stamp card), not over the text.
 */
export function StampSpot({ slot, ...stamp }: { slot: string } & ComponentProps<typeof StampHere>) {
  const { t } = useLingui();
  const computer = useComputer();
  const [handing, setHanding] = useState(false);
  const [here, setHere] = useState(false);
  if (!computer || here || stamp.mock) return <StampHere {...stamp} />;
  const at = document.getElementById(slot);
  if (!at || stamp.alreadyStamped || stamp.status === "closed" || stamp.status === "info") return null;
  return createPortal(
    <>
      <button type="button" onClick={() => setHanding(true)} className={buttonStyle("primary", "md", "inline-flex")}>
        {t`スマートフォンで開く`}
      </button>
      {handing ? (
        <PhoneHandoff
          path={`/spots/${encodeURIComponent(stamp.spotId)}`}
          lead={t`スマートフォンのカメラで読み取ると、このスポットのページが開きます。`}
          here={t`このパソコンでスタンプを押す`}
          onHere={() => setHere(true)}
          onClose={() => setHanding(false)}
        />
      ) : null}
    </>,
    at,
  );
}
