export function DiagnosticBadge({
  label, value, toneClassName, title,
}: {
  label: string;
  value: string;
  toneClassName: string;
  title?: string;
}) {
  return (
    <div title={title}>
      <dt className="text-[10px] uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className={`flex items-center gap-1.5 font-mono text-xs ${toneClassName}`}>
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-current" />
        {value}
      </dd>
    </div>
  );
}
