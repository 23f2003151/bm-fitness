type Row = { label: string; value: string };

/** Hairline spec table. `sample` marks illustrative figures as such. */
export function SpecTable({ rows, sample = false, dark = false }: { rows: Row[]; sample?: boolean; dark?: boolean }) {
  const line = dark ? "border-white/15" : "border-line";
  return (
    <div>
      {sample && (
        <p className={`label mb-3 flex items-center gap-2 ${dark ? "text-white/60" : "text-mute"}`}>
          <span className="inline-block size-1.5 rounded-full bg-signal" aria-hidden />
          Sample data, not final specifications
        </p>
      )}
      <dl className={`grid grid-cols-3 border-t ${line}`}>
        {rows.map((r) => (
          <div key={r.label} className={`border-b ${line} py-3 pr-3 [&:not(:first-child)]:pl-3 [&:not(:first-child)]:border-l ${line}`}>
            <dt className={`label ${dark ? "text-white/55" : "text-mute"}`}>{r.label}</dt>
            <dd className={`num mt-1.5 font-display text-[22px] font-bold uppercase leading-none ${dark ? "text-white" : "text-ink"}`}>
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
