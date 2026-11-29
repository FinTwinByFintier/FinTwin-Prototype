import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';

export interface TourStep {
  target: RefObject<HTMLElement | null>;
  title: string;
  body: string;
}

const PAD = 8;
const GAP = 12;
const MARGIN = 16;

/**
 * Lightweight guided tour (no extra dependencies): a spotlight over the
 * target element and a positioned card. Esc skips, focus stays in the card,
 * works in RTL and at 375 px.
 */
export function GuidedTour({ open, steps, onClose }: { open: boolean; steps: TourStep[]; onClose: (completed: boolean) => void }) {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  const titleId = useId();
  const bodyId = useId();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardH, setCardH] = useState(200);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const available = steps.filter((s) => s.target.current);
  const step = available[Math.min(index, available.length - 1)];
  const last = index >= available.length - 1;
  const stepRef = useRef(step);
  stepRef.current = step;

  useEffect(() => {
    if (open) {
      setIndex(0);
      returnFocus.current = document.activeElement as HTMLElement | null;
    } else if (returnFocus.current) {
      returnFocus.current.focus?.();
      returnFocus.current = null;
    }
  }, [open]);

  const measure = useCallback(() => {
    const el = stepRef.current?.target.current;
    setRect(el ? el.getBoundingClientRect() : null);
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, []);

  // Scroll the target into view, then keep the spotlight in sync.
  useLayoutEffect(() => {
    const el = stepRef.current?.target.current;
    if (!open || !el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    measure();
    let frames = 0;
    let raf = 0;
    const tick = () => { measure(); if (++frames < 40) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, index, measure]);

  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open, index]);

  const finish = useCallback((completed: boolean) => onClose(completed), [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
      return;
    }
    if (e.key === 'Tab' && cardRef.current) {
      const f = Array.from(cardRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (!f.length) return;
      const first = f[0];
      const lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  };

  if (!open || !step) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(352, vw - MARGIN * 2);
  let top = vh / 2 - cardH / 2;
  let start = (vw - cardW) / 2; // distance from the inline-start edge
  if (rect) {
    const below = rect.bottom + PAD + GAP;
    const above = rect.top - PAD - GAP - cardH;
    if (below + cardH <= vh - MARGIN) top = below;
    else if (above >= MARGIN) top = above;
    else top = Math.max(MARGIN, vh - cardH - MARGIN);
    const centerX = rect.left + rect.width / 2;
    const left = Math.min(Math.max(MARGIN, centerX - cardW / 2), vw - cardW - MARGIN);
    start = isRTL ? vw - left - cardW : left;
  }

  return createPortal(
    <div className="fixed inset-0 z-[100]" onKeyDown={onKeyDown}>
      {/* Spotlight: a transparent box with a huge shadow dims everything else. */}
      {rect ? (
        <div
          aria-hidden
          className="fixed rounded-2xl ring-2 ring-primary pointer-events-none transition-all duration-200"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/55" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="fixed bg-card text-card-foreground border rounded-2xl shadow-xl p-4 space-y-3"
        style={{ top, insetInlineStart: start, width: cardW }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              {t('simPage.tour.progress', { current: index + 1, total: available.length })}
            </p>
            <h2 id={titleId} className="font-semibold text-base mt-0.5">{step.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => finish(false)}
            aria-label={t('simPage.tour.skip')}
            className="shrink-0 rounded-full p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
        <p id={bodyId} className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => finish(false)}>{t('simPage.tour.skip')}</Button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setIndex((i) => i - 1)} className="gap-1">
                <ChevronLeft className="w-4 h-4 rtl-flip" aria-hidden />{t('ui.back')}
              </Button>
            )}
            <Button
              ref={primaryRef}
              type="button"
              size="sm"
              className="gap-1"
              onClick={() => (last ? finish(true) : setIndex((i) => i + 1))}
            >
              {last ? t('simPage.tour.finish') : <>{t('simPage.tour.next')}<ChevronRight className="w-4 h-4 rtl-flip" aria-hidden /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
