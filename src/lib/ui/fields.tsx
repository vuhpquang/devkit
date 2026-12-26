import { Field } from "./primitives";

/** A labelled slider with its value next to the label. */
export function Slider({ label, value, onChange, min, max, step = 1, unit = "" }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="flex justify-between gap-2 text-sm font-medium text-fg-muted">
        {label}
        <span className="font-mono text-fg tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="accent-[var(--accent)] w-full" />
    </label>
  );
}

/** The system's colour picker with the hex value. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <Field label={label}>
      <span className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-11 rounded-md border border-line-strong bg-surface p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        />
        <span className="font-mono text-sm text-fg-muted selectable">{value}</span>
      </span>
    </Field>
  );
}
