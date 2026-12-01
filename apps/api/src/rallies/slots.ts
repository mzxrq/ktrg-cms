/**
 * The slot (rally_spots.position) of each place of a rally of places, in order: 1, 2, 3 ... A place in `joined` takes the
 * slot of the place before it, so the two make one seal (a sutra mound with two places, such as 第3経塚 大福山 and 雲山峰;
 * user, 2026-12-01). Each place is still stamped on its own, and the rally needs every place. A joined first place has
 * nothing to join, so it starts slot 1.
 */
export function slotPositions(ids: readonly string[], joined: ReadonlySet<string> = new Set()): number[] {
  let slot = 0;
  return ids.map((id, i) => (i > 0 && joined.has(id) ? slot : ++slot));
}
