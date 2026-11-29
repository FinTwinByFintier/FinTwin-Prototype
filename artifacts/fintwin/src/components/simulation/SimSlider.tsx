import { useEffect, useId, useRef, useState } from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';
import { parseAmount, toInputString } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Text shown next to the label and read by screen readers. */
  display: string;
  minLabel: string;
  maxLabel: string;
  onChange: (v: number) => void;
  onCommit: (v: number) => void;
  help?: string;
  /** Show a number box for exact entry (large ranges). */
  editable?: boolean;
  editLabel?: string;
  suffix?: string;
  maxDecimals?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One scenario slider: label, current value, accessible thumb and an optional exact-entry box. */
export function SimSlider({
  label, value, min, max, step, display, minLabel, maxLabel, onChange, onCommit, help, editable, editLabel, suffix, maxDecimals = 0,
}: Props) {
  const { isRTL } = useLanguage();
  const id = useId();
  const helpId = `${id}-help`;
  const [raw, setRaw] = useState(() => toInputString(value, maxDecimals));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(toInputString(value, maxDecimals));
  }, [value, maxDecimals]);

  const commitTyped = () => {
    const r = parseAmount(raw, maxDecimals);
    if (r.error || r.value == null) {
      setRaw(toInputString(value, maxDecimals));
      return;
    }
    const v = clamp(r.value, min, max);
    setRaw(toInputString(v, maxDecimals));
    onCommit(v);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span id={`${id}-label`} className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-sm font-semibold tabular-nums text-end">{display}</span>
      </div>
      <SliderPrimitive.Root
        dir={isRTL ? 'rtl' : 'ltr'}
        value={[clamp(value, min, max)]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => onCommit(v)}
        className="relative flex w-full touch-none select-none items-center py-2"
      >
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
          <SliderPrimitive.Range className="absolute h-full bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={label}
          aria-valuetext={display}
          aria-describedby={help ? helpId : undefined}
          className="block h-5 w-5 rounded-full border-2 border-primary bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </SliderPrimitive.Root>
      <div className="flex justify-between text-[11px] text-muted-foreground" dir="ltr">
        <span>{isRTL ? maxLabel : minLabel}</span>
        <span>{isRTL ? minLabel : maxLabel}</span>
      </div>
      {editable && (
        <div className="relative">
          <Input
            aria-label={editLabel ?? label}
            inputMode="decimal"
            autoComplete="off"
            dir="ltr"
            value={raw}
            onFocus={() => { focused.current = true; }}
            onBlur={() => { focused.current = false; commitTyped(); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitTyped(); } }}
            onChange={(e) => {
              setRaw(e.target.value);
              const r = parseAmount(e.target.value, maxDecimals);
              if (!r.error && r.value != null) onChange(clamp(r.value, min, max));
            }}
            className={cn('h-9 text-sm text-start', suffix && 'pe-14')}
          />
          {suffix && <span className="absolute inset-y-0 end-3 flex items-center text-xs text-muted-foreground pointer-events-none">{suffix}</span>}
        </div>
      )}
      {help && <p id={helpId} className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

/** Segmented choice (e.g. 30 / 60 / 90 days, equipment type). */
export function SimChoice<T extends string | number>({ label, value, options, onSelect }: {
  label: string; value: T | undefined; options: Array<{ value: T; label: string }>; onSelect: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-2" role="radiogroup" aria-labelledby={id}>
      <span id={id} className="text-sm font-medium text-foreground block">{label}</span>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelect(o.value)}
              className={cn(
                'py-2 px-1 rounded-lg text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/40 hover:text-foreground',
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
