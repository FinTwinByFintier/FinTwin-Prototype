import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseAmount, toInputString, type ParseError } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Props {
  label: ReactNode;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  /** one line of help */
  help?: ReactNode;
  /** e.g. "e.g. 4,500" */
  example?: string;
  suffix?: string;
  maxDecimals?: number;
  integer?: boolean;
  required?: boolean;
  error?: string | null;
  disabled?: boolean;
  id?: string;
  className?: string;
  adornment?: ReactNode;
  max?: number;
}

/**
 * Amount input: accepts commas and Arabic-Indic digits; rejects letters,
 * negatives and e-notation inline; up to 3 decimals (0 for integers).
 */
export function NumberField({ label, value, onChange, help, example, suffix, maxDecimals = 3, integer, required, error, disabled, id, className, adornment, max }: Props) {
  const { t } = useTranslation();
  const auto = useId();
  const fieldId = id ?? auto;
  const [raw, setRaw] = useState(() => toInputString(value, integer ? 0 : maxDecimals));
  const [parseErr, setParseErr] = useState<ParseError>(null);
  const focused = useRef(false);

  // Follow external value changes while not typing.
  useEffect(() => {
    if (!focused.current) setRaw(toInputString(value, integer ? 0 : maxDecimals));
  }, [value, integer, maxDecimals]);

  const handle = (s: string) => {
    setRaw(s);
    const r = parseAmount(s, integer ? 0 : maxDecimals);
    let err = r.error;
    if (!err && max != null && r.value != null && r.value > max) err = 'format';
    setParseErr(err);
    if (!err) onChange(r.value);
  };

  const shownError = parseErr
    ? t(`ui.input.${parseErr === 'decimals' && integer ? 'integer' : parseErr}`, { max: maxDecimals })
    : error ?? null;
  const helpId = `${fieldId}-help`;
  const errId = `${fieldId}-err`;

  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={fieldId} className="flex items-center gap-2 flex-wrap">
        <span>{label}{required && <span className="text-destructive ms-0.5" aria-hidden>*</span>}</span>
        {adornment}
      </Label>
      <div className="relative" dir="ltr">
        <Input
          id={fieldId}
          inputMode={integer ? 'numeric' : 'decimal'}
          autoComplete="off"
          dir="ltr"
          value={raw}
          disabled={disabled}
          placeholder={example}
          aria-invalid={!!shownError}
          aria-describedby={[help ? helpId : '', shownError ? errId : ''].filter(Boolean).join(' ') || undefined}
          onFocus={() => { focused.current = true; }}
          onBlur={() => {
            focused.current = false;
            const r = parseAmount(raw, integer ? 0 : maxDecimals);
            if (!r.error) setRaw(toInputString(r.value, integer ? 0 : maxDecimals));
          }}
          onChange={(e) => handle(e.target.value)}
          className={cn('h-11 text-start', suffix && 'pe-14', shownError && 'border-destructive focus-visible:ring-destructive')}
        />
        {suffix && <span className="absolute inset-y-0 end-3 flex items-center text-xs text-muted-foreground pointer-events-none">{suffix}</span>}
      </div>
      {shownError
        ? <p id={errId} className="text-xs text-destructive">{shownError}</p>
        : help ? <p id={helpId} className="text-xs text-muted-foreground">{help}{example ? <span className="opacity-80"> · {example}</span> : null}</p> : null}
    </div>
  );
}
