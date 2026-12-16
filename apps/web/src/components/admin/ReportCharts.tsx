// The two charts the report page needs beyond VisitCharts: a donut and a two-line chart by month. Plain SVG, server-rendered.
import { areaGeometry, sharePercent } from "@/lib/admin/visits";

const COLORS = ["var(--color-brand)", "var(--color-ruri)", "var(--color-moss)", "var(--color-goal)", "var(--color-accent)", "var(--color-line)"];

export function Donut({ rows, label, empty }: { rows: { key: string; label: string; n: number }[]; label: string; empty: string }) {
  const total = rows.reduce((n, r) => n + r.n, 0);
  if (total === 0) return <p className="text-lg text-muted">{empty}</p>;
  const before = (i: number) => (rows.slice(0, i).reduce((n, r) => n + r.n, 0) / total) * 100;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg role="img" aria-label={label} viewBox="0 0 42 42" className="size-40 shrink-0 -rotate-90">
        {rows.map((r, i) => {
          const part = (r.n / total) * 100;
          const circle = <circle key={r.key} cx="21" cy="21" r="15.915" fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="8" strokeDasharray={`${part} ${100 - part}`} strokeDashoffset={-before(i)} />;
          return circle;
        })}
      </svg>
      <ul className="flex min-w-48 flex-1 flex-col gap-1.5">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-3 text-lg">
            <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="min-w-0 flex-1 break-words">{r.label}</span>
            <span className="tabular-nums text-muted">{sharePercent(r.n, total)}%</span>
            <span className="w-16 text-right font-bold tabular-nums">{r.n.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lines over the same months, on one scale, with the numbers in a table underneath (for reading and for print). */
export function MonthLines({ months, lines, label }: { months: string[]; lines: { label: string; values: number[] }[]; label: string }) {
  const W = 800;
  const H = 180;
  const top = Math.max(0, ...lines.flatMap((l) => l.values));
  return (
    <figure className="flex flex-col gap-3">
      <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[180px] w-full overflow-visible">
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
        {lines.map((l, i) => (
          // Divided by the largest value of all lines, so every line has the same scale.
          <path key={l.label} d={areaGeometry(l.values.map((v) => (top > 0 ? v / top : 0)), W, H).line} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-base tabular-nums">
          <thead>
            <tr>
              <td />
              {months.map((m) => (
                <th key={m} scope="col" className="px-1 font-normal text-muted">
                  {Number(m.slice(5))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.label}>
                <th scope="row" className="max-w-48 truncate pr-2 text-left font-bold">
                  <span aria-hidden="true" className="mr-2 inline-block size-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  {l.label}
                </th>
                {l.values.map((v, j) => (
                  <td key={months[j]} className="px-1">
                    {v.toLocaleString()}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
