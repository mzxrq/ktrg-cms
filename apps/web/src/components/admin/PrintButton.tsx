"use client";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="tap-target rounded-full border border-line px-5 text-base font-bold hover:bg-surface">
      {label}
    </button>
  );
}
