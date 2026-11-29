import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Award, Car, CheckCircle2, Droplets, Loader2, Zap } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/common/NumberField';
import { LoadingState, ErrorState } from '@/components/common/QueryState';
import { api, qk, PROFILE_DERIVED_KEYS } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/* Green self-assessment. Answers are saved on the server; solar panels and
   energy-efficient equipment feed the Green score (existing +8 / +5 rules). */

export interface GreenAnswers {
  solar_panels: boolean;
  energy_efficient_equipment: string[];
  monthly_electricity_consumption: number | null;
  energy_monitoring: boolean;
  renewable_percentage: number | null;
  water_source: string;
  water_recycling: boolean;
  monthly_water_consumption: number | null;
  water_monitoring: boolean;
  employee_commute: string;
  ev_charging: boolean;
  delivery_methods: string[];
  route_optimization: boolean;
  iso14001: boolean;
  green_building: boolean;
  local_green_awards: boolean;
  environmental_audits: boolean;
  sustainability_report: boolean;
}

const EMPTY: GreenAnswers = {
  solar_panels: false, energy_efficient_equipment: [], monthly_electricity_consumption: null, energy_monitoring: false,
  renewable_percentage: null, water_source: '', water_recycling: false, monthly_water_consumption: null, water_monitoring: false,
  employee_commute: '', ev_charging: false, delivery_methods: [], route_optimization: false, iso14001: false, green_building: false,
  local_green_awards: false, environmental_audits: false, sustainability_report: false,
};

export const EQUIPMENT = ['led', 'hvac', 'thermostat', 'appliances', 'motors'] as const;
export const DELIVERY = ['ev', 'bike', 'hybrid', 'fuel', 'courier'] as const;
const WATER = ['municipal', 'well', 'tanker', 'rainwater'] as const;
const COMMUTE = ['personal_car', 'public_transport', 'carpool', 'walk_bike', 'remote'] as const;

const STEPS = [
  { id: 'energy', icon: Zap },
  { id: 'water', icon: Droplets },
  { id: 'transport', icon: Car },
  { id: 'certifications', icon: Award },
] as const;

function Toggle({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)}
      className={cn('w-full text-start flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        value ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-border hover:bg-muted/40')}>
      <span className={cn('w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0', value ? 'bg-emerald-600 border-emerald-600' : 'border-muted-foreground/40')} aria-hidden>
        {value && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
    </button>
  );
}

function Chips({ label, options, value, onChange, prefix }: { label: string; options: readonly string[]; value: string[]; onChange: (v: string[]) => void; prefix: string }) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium mb-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
              className={cn('px-3 py-1.5 rounded-full border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-medium' : 'border-border text-muted-foreground hover:text-foreground')}>
              {t(`${prefix}.${o}`)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Choice({ label, options, value, onChange, prefix }: { label: string; options: readonly string[]; value: string; onChange: (v: string) => void; prefix: string }) {
  const { t } = useTranslation();
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium mb-2">{label}</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)}
            className={cn('px-3 py-2.5 rounded-xl border text-sm text-start transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              value === o ? 'border-primary bg-primary/10 font-medium' : 'border-border hover:bg-muted/40')}>
            {t(`${prefix}.${o}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function GreenAssessment() {
  const { t } = useTranslation();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({ queryKey: qk.greenAssessment, queryFn: api.greenAssessment });
  const [form, setForm] = useState<GreenAnswers>(EMPTY);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (query.data?.answers) setForm({ ...EMPTY, ...(query.data.answers as Partial<GreenAnswers>) });
  }, [query.data]);

  const set = <K extends keyof GreenAnswers>(k: K, v: GreenAnswers[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setSaving(true);
    try {
      await api.saveGreenAssessment(form as unknown as Record<string, unknown>);
      await Promise.all([qc.invalidateQueries({ queryKey: qk.greenAssessment }), ...PROFILE_DERIVED_KEYS.map((k) => qc.invalidateQueries({ queryKey: k }))]);
      toast({ title: t('green.saved') });
      navigate('/green-score');
    } catch {
      toast({ title: t('ui.toast.error'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const StepIcon = STEPS[step].icon;
  return (
    <div className="min-h-screen flex flex-col font-sans bg-background">
      <Navbar />
      <main id="main" className="flex-grow px-4 py-10">
        <div className="max-w-xl mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl font-bold">{t('green.assessmentTitle')}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('green.assessmentSubtitle')}</p>
          </div>
          <ol className="flex gap-2 mb-6" aria-label={t('green.progress')}>
            {STEPS.map((s, i) => (
              <li key={s.id} className={cn('flex-1 h-1.5 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} aria-current={i === step ? 'step' : undefined}>
                <span className="sr-only">{t(`green.step.${s.id}`)}</span>
              </li>
            ))}
          </ol>
          {query.isLoading ? <LoadingState /> : query.isError ? <ErrorState onRetry={() => query.refetch()} /> : (
            <div className="bg-card border rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center" aria-hidden><StepIcon className="w-5 h-5" /></span>
                <h2 className="text-lg font-semibold">{t(`green.step.${STEPS[step].id}`)}</h2>
              </div>

              {step === 0 && (<>
                <Toggle label={t('green.q.solar')} sub={t('green.q.solarSub')} value={form.solar_panels} onChange={(v) => set('solar_panels', v)} />
                <Chips label={t('green.q.equipment')} options={EQUIPMENT} value={form.energy_efficient_equipment} onChange={(v) => set('energy_efficient_equipment', v)} prefix="green.equipment" />
                <NumberField label={t('green.q.electricity')} value={form.monthly_electricity_consumption} onChange={(v) => set('monthly_electricity_consumption', v)} suffix="kWh" help={t('green.q.electricityHelp')} />
                <NumberField label={t('green.q.renewable')} value={form.renewable_percentage} onChange={(v) => set('renewable_percentage', v)} suffix="%" max={100} maxDecimals={0} />
                <Toggle label={t('green.q.energyMonitoring')} value={form.energy_monitoring} onChange={(v) => set('energy_monitoring', v)} />
              </>)}
              {step === 1 && (<>
                <Choice label={t('green.q.waterSource')} options={WATER} value={form.water_source} onChange={(v) => set('water_source', v)} prefix="green.water" />
                <NumberField label={t('green.q.waterUse')} value={form.monthly_water_consumption} onChange={(v) => set('monthly_water_consumption', v)} suffix="L" />
                <Toggle label={t('green.q.recycling')} value={form.water_recycling} onChange={(v) => set('water_recycling', v)} />
                <Toggle label={t('green.q.waterMonitoring')} value={form.water_monitoring} onChange={(v) => set('water_monitoring', v)} />
              </>)}
              {step === 2 && (<>
                <Choice label={t('green.q.commute')} options={COMMUTE} value={form.employee_commute} onChange={(v) => set('employee_commute', v)} prefix="green.commute" />
                <Chips label={t('green.q.delivery')} options={DELIVERY} value={form.delivery_methods} onChange={(v) => set('delivery_methods', v)} prefix="green.delivery" />
                <Toggle label={t('green.q.ev')} value={form.ev_charging} onChange={(v) => set('ev_charging', v)} />
                <Toggle label={t('green.q.routes')} value={form.route_optimization} onChange={(v) => set('route_optimization', v)} />
              </>)}
              {step === 3 && (<>
                {(['iso14001', 'green_building', 'local_green_awards', 'environmental_audits', 'sustainability_report'] as const).map((k) => (
                  <Toggle key={k} label={t(`green.q.${k}`)} value={form[k]} onChange={(v) => set(k, v)} />
                ))}
                <p className="text-xs text-muted-foreground">{t('green.scoreNote')}</p>
              </>)}

              <div className="flex items-center justify-between pt-2">
                <Button variant="ghost" className="gap-2" onClick={() => (step > 0 ? setStep(step - 1) : navigate('/dashboard'))}>
                  <ArrowLeft className="w-4 h-4 rtl-flip" aria-hidden />{t('ui.back')}
                </Button>
                {step < STEPS.length - 1 ? (
                  <Button className="gap-2" onClick={() => setStep(step + 1)}>{t('ui.continue')}<ArrowRight className="w-4 h-4 rtl-flip" aria-hidden /></Button>
                ) : (
                  <Button className="gap-2" onClick={submit} disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin" />}{t('green.submit')}</Button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
