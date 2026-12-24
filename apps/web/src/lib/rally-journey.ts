/** A walking time in whole hours and minutes ("2 h 30 min"). */
export function walkTime(minutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}
