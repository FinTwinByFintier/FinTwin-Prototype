import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { ArrowRight, Building2, Loader2, Save } from 'lucide-react';
import { BUSINESS_TYPES, SECTORS } from '@workspace/core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { NumberField } from '@/components/common/NumberField';
import { SourceTag } from '@/components/common/SourceTag';
import { WhyButton } from '@/components/common/Why';
import { useToast } from '@/hooks/use-toast';
import { api, qk, type ProfileView } from '@/lib/api';
import { businessTypeLabel, sectorLabel } from './labels';
import { SectionCard, useApiErrorMessage, useInvalidateProfile } from './shared';

/** Business name, type, sector and employees → PUT /profile (server recalculates category, scores, insights). */
export function BusinessSection({ view }: { view: ProfileView }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidateProfile();
  const errMsg = useApiErrorMessage();
  const p = view.profile;

  const [name, setName] = useState(p.businessName ?? '');
  const [type, setType] = useState(p.businessType ?? '');
  const [sector, setSector] = useState(p.sector ?? '');
  const [employees, setEmployees] = useState<number | null>(p.employees);

  // Follow server changes (e.g. after a registry lookup fills the name).
  useEffect(() => {
    setName(p.businessName ?? '');
    setType(p.businessType ?? '');
    setSector(p.sector ?? '');
    setEmployees(p.employees);
  }, [p.businessName, p.businessType, p.sector, p.employees]);

  const dirty = name.trim() !== (p.businessName ?? '') || type !== (p.businessType ?? '') || sector !== (p.sector ?? '') || employees !== p.employees;

  const save = useMutation({
    mutationFn: () => api.updateProfile({
      businessName: name.trim() || null,
      businessType: type || null,
      sector: sector || null,
      employees,
    }),
    onSuccess: async (next) => {
      qc.setQueryData(qk.profile, next);
      await invalidate();
      toast({
        title: t('prof.business.saved'),
        description: next.classification ? t('prof.business.savedCategory', { category: t(`classification.${next.classification.category}`) }) : undefined,
      });
    },
    onError: (e) => toast({ title: errMsg(e), variant: 'destructive' }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!save.isPending) save.mutate();
  };

  const typeOptions: string[] = [...BUSINESS_TYPES];
  if (p.businessType && !typeOptions.includes(p.businessType)) typeOptions.push(p.businessType);
  const sectorOptions: string[] = [...SECTORS];
  if (p.sector && !sectorOptions.includes(p.sector)) sectorOptions.push(p.sector);
  const fs = p.fieldSources ?? {};
  const cls = view.classification;

  return (
    <SectionCard title={t('prof.business.title')} sub={t('prof.business.sub')} id="business">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="prof-name" className="flex items-center gap-2 flex-wrap">
            <Building2 className="w-3.5 h-3.5" aria-hidden />{t('prof.business.name')}
            {fs.businessName && <SourceTag info={fs.businessName} />}
          </Label>
          <Input id="prof-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} className="h-11" autoComplete="organization" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="prof-type" className="flex items-center gap-2 flex-wrap">
              {t('prof.business.type')}{fs.businessType && <SourceTag info={fs.businessType} />}
            </Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger id="prof-type" className="h-11"><SelectValue placeholder={t('prof.business.selectType')} /></SelectTrigger>
              <SelectContent>
                {typeOptions.map((o) => <SelectItem key={o} value={o}>{businessTypeLabel(t, o)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prof-sector" className="flex items-center gap-2 flex-wrap">
              {t('prof.business.sector')}{fs.sector && <SourceTag info={fs.sector} />}
            </Label>
            <Select value={sector} onValueChange={setSector}>
              <SelectTrigger id="prof-sector" className="h-11"><SelectValue placeholder={t('prof.business.selectSector')} /></SelectTrigger>
              <SelectContent>
                {sectorOptions.map((o) => <SelectItem key={o} value={o}>{sectorLabel(t, o)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <NumberField
          id="prof-employees"
          label={t('prof.business.employees')}
          value={employees}
          onChange={setEmployees}
          integer
          max={100000}
          help={t('prof.business.employeesHelp')}
          example={t('prof.business.employeesExample')}
          adornment={fs.employees ? <SourceTag info={fs.employees} /> : undefined}
          className="sm:max-w-xs"
        />

        <div className="bg-muted/40 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">{t('prof.business.category')}</span>
          {cls ? (
            <span className="flex items-center gap-2 font-semibold">
              {t(`classification.${cls.category}`)}
              <WhyButton why={cls.why} title={t('prof.business.category')} />
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">{t('prof.business.noCategory')}</span>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <Link href="/onboarding/review" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t('prof.business.editNumbers')}<ArrowRight className="w-3.5 h-3.5 rtl-flip" aria-hidden />
          </Link>
          <Button type="submit" disabled={!dirty || save.isPending} className="gap-2">
            {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Save className="w-4 h-4" aria-hidden />}
            {save.isPending ? t('prof.business.saving') : t('prof.business.save')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
