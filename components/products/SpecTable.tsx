type Row = { label: string; value: string };

/** Hairline table of plain, visible facts about a station. */
export function SpecTable({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-3 border-t border-rule">
      {rows.map((r, i) => (
        <div key={r.label} className={`border-b border-rule py-3.5 ${i ? "border-l pl-4" : "pr-4"}`}>
          <dt className="label text-[10px] text-ash">{r.label}</dt>
          <dd className="mt-2 font-display text-[18px] font-medium uppercase leading-tight tracking-[0.02em] text-ivory">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
