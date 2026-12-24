/** A bar showing how far along a rally is. The numbers beside it say it all; the bar is a bonus. */
export function Bar({ stamped, total, label }: { stamped: number; total: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={stamped}
      className="h-4 overflow-hidden rounded-full border-2 border-line bg-paper"
    >
      <div className="h-full bg-moss" style={{ width: `${(total > 0 ? stamped / total : 0) * 100}%` }} />
    </div>
  );
}
