'use client';

/** An equal-width segmented control (the same pattern as the library's poet sort). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  asTabs = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** Announce as tabs (they switch a panel) instead of toggle buttons. */
  asTabs?: boolean;
}) {
  return (
    <div
      role={asTabs ? 'tablist' : 'group'}
      aria-label={label}
      className="grid rounded-full border border-line bg-surface p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={asTabs ? 'tab' : undefined}
            aria-selected={asTabs ? active : undefined}
            aria-pressed={asTabs ? undefined : active}
            onClick={() => onChange(option.value)}
            className={`min-h-10 cursor-pointer rounded-full px-2 text-sm transition-colors duration-150 ${
              active ? 'bg-action font-semibold text-on-action' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
