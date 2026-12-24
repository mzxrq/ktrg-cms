"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Motion for pages that are read (docs/design-language.md, Motion): the landing page, the story, and the stamp book and course
// page for the marks below. The words of every chapter (and its headline) rise and
// fade in as the chapter arrives, and the ridge draws itself as it scrolls by. The chapters keep their own static grounds:
// the page's ground used to crossfade between them, which flashed grey and cream as you scrolled, so it is gone.
//
// The words are hidden by CSS before the script runs (`.story-pending`, only when the visitor allows motion and calm is
// off) so they never show and then jump. Everything that could go wrong gives them back: no script (<noscript>), GSAP
// failing to load (the catch), reduced motion or calm (the rule never applies; the effect leaves at once).
const HIDDEN = "[data-reveal] > *, [data-ground] h2";

// Things that arrive once, each when it is itself on screen (2026-12-24): a photo opens from its left edge, an earned stamp is
// pressed down, a course's height profile is drawn from its start. Seen by an IntersectionObserver, not a scroll position
// worked out beforehand: a fold opening or closing above moves them, and none may be left hidden.
const ARRIVALS: Record<string, { from: gsap.TweenVars; to: gsap.TweenVars }> = {
  "[data-open]": { from: { clipPath: "inset(0% 100% 0% 0%)" }, to: { clipPath: "inset(0% 0% 0% 0%)", duration: 1.1, ease: "power3.inOut" } },
  "[data-stamp]": { from: { opacity: 0, scale: 1.5, rotation: -6 }, to: { opacity: 1, scale: 1, rotation: 0, duration: 0.4, ease: "power2.in" } },
  "[data-draw]": { from: { clipPath: "inset(0% 100% 0% 0%)" }, to: { clipPath: "inset(0% 0% 0% 0%)", duration: 1.6, ease: "power1.inOut" } },
};

/** `still`: everything shown at once, no motion (the admin's preview scrolls inside a box, which scroll triggers on the window never see). */
export function StoryMotion({ children, className = "", still = false }: { children: ReactNode; className?: string; still?: boolean }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const show = () => el.classList.remove("story-pending");
    if (still || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches || document.documentElement.hasAttribute("data-calm")) {
      show();
      return;
    }
    // The visitor's フェードだけ level: the words only fade in; nothing rises, blurs, draws or drifts.
    const fadeOnly = document.documentElement.hasAttribute("data-fade");
    let stop = () => {};
    let gone = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
      .then(([{ gsap }, { ScrollTrigger }]) => {
        if (gone) return;
        gsap.registerPlugin(ScrollTrigger);
        const mm = gsap.matchMedia();
        // matchMedia: if the visitor turns reduced motion on while the page is open, everything is reverted to the plain page.
        mm.add("(prefers-reduced-motion: no-preference)", () => {
          // One chapter at a time: its headline first, then its blocks one after another, once.
          gsap.utils.toArray<HTMLElement>("[data-ground]", el).forEach((g) => {
            if (g.closest("[data-journey]")) return; // the journey has its own scene (JourneyScene)
            const parts = Array.from(g.querySelectorAll<HTMLElement>(HIDDEN));
            if (parts.length === 0) return;
            // opacity, never autoAlpha: visibility:hidden would take the links and buttons out of Tab and screen readers until scrolled to.
            gsap.set(parts, fadeOnly ? { opacity: 0 } : { opacity: 0, y: 28, filter: "blur(6px)" });
            gsap.to(parts, {
              opacity: 1,
              ...(fadeOnly ? {} : { y: 0, filter: "blur(0px)" }),
              duration: 1,
              stagger: 0.14,
              ease: "power3.out",
              clearProps: "filter,transform", // leave no stacking context or blur behind once settled
              scrollTrigger: { trigger: g, start: "top 78%", once: true },
            });
          });
          const plays = new Map<Element, (delay: number) => void>();
          const seen = new IntersectionObserver(
            (entries) =>
              entries
                .filter((e) => e.isIntersecting)
                .forEach((e, i) => {
                  seen.unobserve(e.target);
                  plays.get(e.target)?.(Math.min(i * 0.12, 1.5)); // several at once: one after another
                }),
            { rootMargin: "0px 0px -10% 0px" },
          );
          for (const [mark, { from, to }] of Object.entries(ARRIVALS)) {
            el.querySelectorAll(mark).forEach((d) => {
              gsap.set(d, fadeOnly ? { opacity: 0 } : from);
              plays.set(d, (delay) => gsap.to(d, { ...(fadeOnly ? { opacity: 1, duration: 0.6 } : to), delay, clearProps: "opacity,transform,clipPath" }));
              seen.observe(d);
            });
          }
          const stopSeeing = () => seen.disconnect();
          show(); // after gsap.set, in the same tick: no frame where the words are neither hidden nor positioned
          if (fadeOnly) return stopSeeing;
          // The ridge draws as it passes: pathLength="1" on the path, so the dash is the whole line at any size.
          gsap.utils.toArray<SVGPathElement>("[data-ridge]", el).forEach((path) => {
            if (path.closest("[data-journey]")) return;
            gsap.fromTo(path, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: path.ownerSVGElement ?? path, start: "top 90%", end: "bottom 45%", scrub: 0.6 } });
          });
          // The decorations (Decor.tsx) move gently: `data-parallax` drifts a few percent against the scroll while its chapter
          // passes, and `data-grow` (the kuzu vine) is uncovered from the top as the chapter scrolls by. Both leave the scene's
          // own drawings alone (they follow --journey), and neither runs for reduced motion or calm.
          gsap.utils.toArray<HTMLElement>("[data-parallax]", el).forEach((d) => {
            if (d.closest("[data-journey]")) return;
            gsap.fromTo(d, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: d.closest("[data-ground]") ?? d, start: "top bottom", end: "bottom top", scrub: true } });
          });
          gsap.utils.toArray<HTMLElement>("[data-grow]", el).forEach((d) => {
            if (d.closest("[data-journey]")) return;
            // At the top of a page (the story's header) there is no scroll to follow: it grows by itself, once.
            if (!d.closest("[data-ground]")) {
              gsap.fromTo(d, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 3, ease: "power1.inOut", clearProps: "clipPath" });
              return;
            }
            gsap.fromTo(d, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", ease: "none", scrollTrigger: { trigger: d.closest("[data-ground]"), start: "top 70%", end: "bottom 55%", scrub: true } });
          });
          // A photo drifts a little inside its frame, enlarged by as much as it moves so no edge shows.
          gsap.utils.toArray<HTMLElement>("[data-drift]", el).forEach((d) => {
            gsap.fromTo(d, { yPercent: -4, scale: 1.09 }, { yPercent: 4, scale: 1.09, ease: "none", scrollTrigger: { trigger: d.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
          });
          return stopSeeing;
        });
        stop = () => mm.revert();
      })
      .catch(show);
    return () => {
      gone = true;
      stop();
    };
  }, [still]);

  return (
    <div ref={root} className={`story-pending ${className}`}>
      <noscript>
        <style>{".story-pending [data-reveal] > *, .story-pending [data-ground] h2, .story-pending :is([data-open], [data-stamp], [data-draw], [data-grow]) { opacity: 1 !important; transform: none !important; }"}</style>
      </noscript>
      {children}
    </div>
  );
}
