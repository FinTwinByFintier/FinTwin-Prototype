import { createContext, useContext, type ReactNode } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { ArrowRight, Loader2 } from 'lucide-react';
import type { ProfileData } from '@workspace/core';
import type { ProfileView } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { SourceTag } from '@/components/common/SourceTag';
import { cn } from '@/lib/utils';

/* ── Steps ─────────────────────────────────────────────────────────── */

export const STEPS = [
  'registration', 'business', 'size', 'classification', 'consent', 'connect', 'numbers', 'assessment', 'review',
] as const;
export type StepSlug = (typeof STEPS)[number];
export const TOTAL_STEPS = STEPS.length;

export const isStepSlug = (s: string | undefined): s is StepSlug => !!s && (STEPS as readonly string[]).includes(s);
/** 1-based step number (matches profile.onboardingStep). */
export const stepNumber = (s: StepSlug) => STEPS.indexOf(s) + 1;
export const slugOf = (n: number): StepSlug => STEPS[Math.min(Math.max(Math.round(n) || 1, 1), TOTAL_STEPS) - 1];

/* ── Context shared by every step ──────────────────────────────────── */

export type ProfilePatch = Partial<ProfileData>;

export interface ContinueOptions {
  /** Field names in this patch whose values came from the estimate flow. */
  estimatedFields?: string[];
  /** Override the next step (defaults to the following step). */
  next?: StepSlug;
  /** Success toast title (omit for no toast). */
  toast?: string;
}

export interface ObContextValue {
  view: ProfileView;
  profile: ProfileData;
  step: StepSlug;
  /** `?return=review` — Continue saves and goes back to the review. */
  returnToReview: boolean;
  /** A non-revoked data_processing consent exists. */
  dataConsent: boolean;
  /** Save without navigating. Returns the new view (or null on failure — a toast is shown). */
  save: (patch: ProfilePatch, opts?: { estimatedFields?: string[]; toast?: string }) => Promise<ProfileView | null>;
  /** Save (including onboardingStep) and move to the next step, or back to the review. */
  saveAndContinue: (patch: ProfilePatch, opts?: ContinueOptions) => Promise<boolean>;
  saving: boolean;
  goTo: (slug: StepSlug, opts?: { replace?: boolean; hash?: string }) => void;
  goBack: () => void;
  /** The step "Back" goes to (null on the first step). */
  prevStep: StepSlug | null;
}

const ObContext = createContext<ObContextValue | null>(null);
export const ObProvider = ObContext.Provider;
export function useOb(): ObContextValue {
  const v = useContext(ObContext);
  if (!v) throw new Error('useOb must be used inside the onboarding page');
  return v;
}

/* ── Translation helpers for stored English values ─────────────────── */

const BUSINESS_TYPE_KEY: Record<string, string> = {
  LLC: 'llc', 'Sole Proprietorship': 'sole', Partnership: 'partnership', Other: 'other',
};
const SECTOR_KEY: Record<string, string> = {
  'Retail & Trade': 'retail', 'Food & Hospitality': 'food', 'Small Manufacturing': 'manufacturing', Services: 'services',
  'Professional Services': 'professional', Agriculture: 'agriculture', 'Crafts & Trades': 'crafts', Other: 'other',
};
/** Stored as plain English values (language-independent). */
export const COLLATERAL_TYPES = ['Real estate', 'Vehicle', 'Equipment', 'Deposit', 'Personal guarantee', 'Other'] as const;
const COLLATERAL_KEY: Record<string, string> = {
  'Real estate': 'realEstate', Vehicle: 'vehicle', Equipment: 'equipment', Deposit: 'deposit', 'Personal guarantee': 'guarantee', Other: 'other',
};

export function useLabels() {
  const { t } = useTranslation();
  return {
    businessType: (v: string | null | undefined) => (v ? (BUSINESS_TYPE_KEY[v] ? t(`ob.businessType.${BUSINESS_TYPE_KEY[v]}`) : v) : ''),
    sector: (v: string | null | undefined) => (v ? (SECTOR_KEY[v] ? t(`ob.sector.${SECTOR_KEY[v]}`) : v) : ''),
    collateral: (v: string | null | undefined) => (v ? (COLLATERAL_KEY[v] ? t(`ob.collateralType.${COLLATERAL_KEY[v]}`) : v) : ''),
  };
}

/* ── Layout ────────────────────────────────────────────────────────── */

/**
 * The one centered card every step uses: icon in a soft yellow circle,
 * title + subtitle, content, then a quiet Back/Edit at the bottom start
 * and the yellow primary button with an arrow at the bottom end.
 */
export function StepCard({
  icon, title, subtitle, children, footer, className, badge,
}: {
  icon: ReactNode; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; footer?: ReactNode; className?: string; badge?: ReactNode;
}) {
  return (
    <section className={cn('bg-card text-card-foreground border border-border rounded-3xl shadow-sm p-5 sm:p-8', className)} aria-labelledby="ob-step-title">
      <header className="text-center mb-6">
        <div className="w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center mx-auto mb-4" aria-hidden>
          {icon}
        </div>
        <h1 id="ob-step-title" tabIndex={-1} style={{ outline: 'none' }} className="text-xl sm:text-2xl font-bold tracking-tight">
          {title}
        </h1>
        {subtitle && <p className="mt-2 text-sm text-muted-foreground max-w-md mx-auto">{subtitle}</p>}
        {badge && <div className="mt-3 flex justify-center">{badge}</div>}
      </header>
      <div className="space-y-5">{children}</div>
      {footer && <div className="mt-8 pt-5 border-t border-border">{footer}</div>}
    </section>
  );
}

/** Footer row: Back/Edit (ghost) at the start, primary (with arrow) at the end. */
export function StepFooter({
  back, primary, extra,
}: {
  back?: { label?: string; onClick: () => void } | null;
  primary?: { label?: string; onClick: () => void; disabled?: boolean; loading?: boolean; noArrow?: boolean } | null;
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        {back && (
          <Button type="button" variant="ghost" className="rounded-full" onClick={back.onClick}>
            {back.label ?? t('ob.back')}
          </Button>
        )}
        {extra}
      </div>
      {primary && (
        <Button
          type="button"
          className="rounded-full px-6 ms-auto"
          onClick={primary.onClick}
          disabled={primary.disabled || primary.loading}
          aria-busy={primary.loading || undefined}
        >
          {primary.loading && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}
          {primary.label ?? t('ob.continue')}
          {!primary.noArrow && !primary.loading && <ArrowRight className="w-4 h-4 ms-2 rtl-flip" aria-hidden />}
        </Button>
      )}
    </div>
  );
}

/** Standard footer for a step: Back + Continue (label switches when editing from the review). */
export function useFooterLabels() {
  const { t } = useTranslation();
  const { returnToReview } = useOb();
  return {
    continueLabel: returnToReview ? t('ob.saveReturn') : t('ob.continue'),
    backLabel: returnToReview ? t('ob.backToReview') : t('ob.back'),
  };
}

/** Label suffix showing where the saved value came from. */
export function FieldSource({ profile, field }: { profile: ProfileData; field: string }) {
  const info = profile.fieldSources?.[field];
  if (!info) return null;
  return <SourceTag info={info} />;
}

/** "See our Terms & Conditions and Privacy Policy" — both open in a new tab. */
export function LegalLinks({ i18nKey = 'ob.legalLinks', className }: { i18nKey?: string; className?: string }) {
  const link = 'text-primary font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded';
  return (
    <span className={className}>
      <Trans
        i18nKey={i18nKey}
        components={{
          terms: <a href="/terms" target="_blank" rel="noreferrer" className={link} />,
          privacy: <a href="/privacy" target="_blank" rel="noreferrer" className={link} />,
        }}
      />
    </span>
  );
}

/** Pick-one card used for Yes/No and method choices. */
export function ChoiceCard({
  selected, onSelect, icon, title, body, id,
}: { selected: boolean; onSelect: () => void; icon: ReactNode; title: string; body?: string; id?: string }) {
  return (
    <button
      type="button"
      id={id}
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'w-full flex flex-col items-center gap-2 p-4 sm:p-5 rounded-2xl border-2 text-center transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        selected ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-muted/40',
      )}
    >
      <span className={cn('w-10 h-10 rounded-full flex items-center justify-center', selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')} aria-hidden>
        {icon}
      </span>
      <span className="font-semibold">{title}</span>
      {body && <span className="text-xs text-muted-foreground">{body}</span>}
    </button>
  );
}

/** Inline alert box (info / success / warning / error) using theme tokens. */
export function Notice({ tone = 'info', icon, title, children, className, role }: {
  tone?: 'info' | 'success' | 'warning' | 'error'; icon?: ReactNode; title?: ReactNode; children?: ReactNode; className?: string; role?: 'alert' | 'status';
}) {
  const tones = {
    info: 'bg-muted/50 border-border',
    success: 'bg-emerald-500/10 border-emerald-500/30',
    warning: 'bg-amber-500/10 border-amber-500/30',
    error: 'bg-destructive/10 border-destructive/30',
  } as const;
  const titleTone = {
    info: 'text-foreground',
    success: 'text-emerald-800 dark:text-emerald-300',
    warning: 'text-amber-900 dark:text-amber-200',
    error: 'text-destructive',
  } as const;
  return (
    <div role={role} className={cn('flex gap-3 rounded-2xl border p-3 sm:p-4 text-sm', tones[tone], className)}>
      {icon && <span className={cn('shrink-0 mt-0.5', titleTone[tone])} aria-hidden>{icon}</span>}
      <div className="min-w-0 space-y-1">
        {title && <p className={cn('font-semibold', titleTone[tone])}>{title}</p>}
        {children && <div className="text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}
