import type { Profile } from "./elevation-profile";

/** The SVG paths of a small elevation strip (the fly-along's bar), from a profile built by buildProfile, in a w x h box. */
export function stripPaths(profile: Pick<Profile, "dist" | "ele" | "totalM" | "min" | "max">, w: number, h: number): { line: string; area: string } {
  const span = profile.max - profile.min || 1;
  const pts = profile.dist.map((d, i) => {
    const x = profile.totalM > 0 ? (d / profile.totalM) * w : 0;
    const y = h - ((profile.ele[i]! - profile.min) / span) * h;
    return `${x.toFixed(1)} ${Math.min(h, Math.max(0, y)).toFixed(1)}`;
  });
  const line = `M${pts.join("L")}`;
  return { line, area: `${line}L${w} ${h}L0 ${h}Z` };
}
