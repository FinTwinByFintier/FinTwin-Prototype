import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Store } from 'lucide-react';
import { BUSINESS_TYPES, SECTORS } from '@workspace/core';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { NumberField } from '@/components/common/NumberField';
import { DemoBadge } from '@/components/common/DemoBadge';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { FieldSource, Notice, StepCard, StepFooter, useFooterLabels, useLabels, useOb } from './shared';

const today = () => new Date().toISOString().slice(0, 10);

export function StepBusiness() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { profile, saveAndContinue, saving, goTo, goBack, returnToReview } = useOb();
  const { continueLabel, backLabel } = useFooterLabels();
  const registered = profile.isRegistered === true;

  const [name, setName] = useState(profile.businessName ?? '');
  const [type, setType] = useState(profile.businessType ?? '');
  const [sector, setSector] = useState(profile.sector ?? '');
  const [capital, setCapital] = useState<number | null>(profile.capitalJod);
  const [date, setDate] = useState(profile.registrationDate ?? '');
  const [years, setYears] = useState<number | null>(profile.registrationDate ? null : profile.yearsInOperation);
  const [tried, setTried] = useState(false);

  const nameId = useId();
  const typeId = useId();
  const sectorId = useId();
  const dateId = useId();

  const dateInvalid = !!date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today() || date < '1900-01-01');
  const errors = {
    name: !name.trim() ? t('ob.business.nameRequired') : null,
    type: !type ? t('ob.business.chooseOne') : null,
    sector: !sector ? t('ob.business.chooseOne') : null,
    capital: registered && capital == null ? t('ob.business.capitalRequired') : null,
    date: dateInvalid ? t('ob.business.dateInvalid') : registered && !date ? t('ob.business.dateRequired') : null,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (k: keyof typeof errors) => (tried ? errors[k] : k === 'date' && dateInvalid ? errors.date : null);

  const onContinue = () => {
    setTried(true);
    if (!valid) return;
    void saveAndContinue({
      businessName: name.trim(),
      businessType: type,
      sector,
      capitalJod: capital,
      registrationDate: date || null,
      // With a date, the server derives years in operation; otherwise ask directly.
      ...(date ? {} : { yearsInOperation: years }),
    });
  };

  const typeOptions: string[] = [...BUSINESS_TYPES];
  if (type && !typeOptions.includes(type)) typeOptions.push(type);
  const sectorOptions: string[] = [...SECTORS];
  if (sector && !sectorOptions.includes(sector)) sectorOptions.push(sector);

  const savedDateMatches = !!date && date === profile.registrationDate && profile.yearsInOperation != null;

  return (
    <StepCard
      icon={<Store className="w-7 h-7" />}
      title={t('ob.business.title')}
      subtitle={t('ob.business.subtitle')}
      footer={
        <StepFooter
          back={registered && !returnToReview
            ? { label: t('ob.business.changeNumber'), onClick: () => goTo('registration') }
            : { label: backLabel, onClick: goBack }}
          primary={{ label: continueLabel, onClick: onContinue, loading: saving }}
        />
      }
    >
      {profile.registryVerified ? (
        <Notice
          tone="success"
          role="status"
          icon={<BadgeCheck className="w-5 h-5" />}
          title={<span className="inline-flex items-center gap-2 flex-wrap">{t('ob.business.verifiedTitle')} <DemoBadge /></span>}
        >
          {t('ob.business.verifiedBody')}
        </Notice>
      ) : registered && profile.registrationNumber ? (
        <Notice tone="info">{t('ob.business.notVerified')}</Notice>
      ) : null}

      {registered && profile.registrationNumber && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3 text-sm">
          <span className="text-muted-foreground">{t('ob.business.registrationNumber')}</span>
          <span className="font-semibold tabular-nums" dir="ltr">{profile.registrationNumber}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={nameId} className="flex items-center gap-2 flex-wrap">
          <span>{t('ob.business.name')}<span className="text-destructive ms-0.5" aria-hidden>*</span></span>
          <FieldSource profile={profile} field="businessName" />
        </Label>
        <Input
          id={nameId}
          value={name}
          maxLength={200}
          autoComplete="organization"
          placeholder={t('ob.business.nameExample')}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!show('name')}
          aria-describedby={show('name') ? `${nameId}-err` : undefined}
          className={cn('h-11', show('name') && 'border-destructive')}
        />
        {show('name') && <p id={`${nameId}-err`} className="text-xs text-destructive">{show('name')}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor={typeId} className="flex items-center gap-2 flex-wrap">
            <span>{t('ob.business.type')}<span className="text-destructive ms-0.5" aria-hidden>*</span></span>
            <FieldSource profile={profile} field="businessType" />
          </Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id={typeId} className={cn('h-11', show('type') && 'border-destructive')} aria-invalid={!!show('type')}>
              <SelectValue placeholder={t('ob.business.typePlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {typeOptions.map((v) => <SelectItem key={v} value={v}>{labels.businessType(v)}</SelectItem>)}
            </SelectContent>
          </Select>
          {show('type') && <p className="text-xs text-destructive">{show('type')}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={sectorId} className="flex items-center gap-2 flex-wrap">
            <span>{t('ob.business.sector')}<span className="text-destructive ms-0.5" aria-hidden>*</span></span>
            <FieldSource profile={profile} field="sector" />
          </Label>
          <Select value={sector} onValueChange={setSector}>
            <SelectTrigger id={sectorId} className={cn('h-11', show('sector') && 'border-destructive')} aria-invalid={!!show('sector')}>
              <SelectValue placeholder={t('ob.business.sectorPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {sectorOptions.map((v) => <SelectItem key={v} value={v}>{labels.sector(v)}</SelectItem>)}
            </SelectContent>
          </Select>
          {show('sector') && <p className="text-xs text-destructive">{show('sector')}</p>}
        </div>
      </div>

      <NumberField
        label={t(registered ? 'ob.business.capital' : 'ob.business.capitalUnregistered')}
        value={capital}
        onChange={setCapital}
        help={t(registered ? 'ob.business.capitalHelp' : 'ob.business.capitalHelpUnregistered')}
        example={t('ob.business.capitalExample')}
        suffix={t('ob.jod')}
        required={registered}
        error={show('capital')}
        adornment={<>
          <FieldSource profile={profile} field="capitalJod" />
          {!registered && <span className="text-xs font-normal text-muted-foreground">{t('ob.optional')}</span>}
        </>}
      />

      <div className="space-y-1.5">
        <Label htmlFor={dateId} className="flex items-center gap-2 flex-wrap">
          <span>
            {t(registered ? 'ob.business.date' : 'ob.business.dateUnregistered')}
            {registered && <span className="text-destructive ms-0.5" aria-hidden>*</span>}
          </span>
          <FieldSource profile={profile} field="registrationDate" />
          {!registered && <span className="text-xs font-normal text-muted-foreground">{t('ob.optional')}</span>}
        </Label>
        <Input
          id={dateId}
          type="date"
          value={date}
          max={today()}
          min="1900-01-01"
          onChange={(e) => setDate(e.target.value)}
          aria-invalid={!!show('date')}
          aria-describedby={`${dateId}-help`}
          className={cn('h-11', show('date') && 'border-destructive')}
        />
        <p id={`${dateId}-help`} className={cn('text-xs', show('date') ? 'text-destructive' : 'text-muted-foreground')}>
          {show('date') ?? t(registered ? 'ob.business.dateHelp' : 'ob.business.dateHelpUnregistered')}
        </p>
      </div>

      {date ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-4 py-3 text-sm" aria-live="polite">
          <span>
            <span className="block text-muted-foreground">{t('ob.business.years')}</span>
            <span className="block text-xs text-muted-foreground">
              {savedDateMatches ? t('ob.business.yearsCalculated') : t('ob.business.yearsWillCalculate')}
            </span>
          </span>
          {savedDateMatches && (
            <span className="font-semibold tabular-nums whitespace-nowrap">{t('ob.business.yearsValue', { n: formatNumber(profile.yearsInOperation, 1) })}</span>
          )}
        </div>
      ) : (
        <NumberField
          label={t('ob.business.years')}
          value={years}
          onChange={setYears}
          maxDecimals={1}
          max={100}
          help={t('ob.business.yearsHelp')}
          example={t('ob.business.yearsExample')}
          suffix={t('ui.unit.years')}
          adornment={<FieldSource profile={profile} field="yearsInOperation" />}
        />
      )}
    </StepCard>
  );
}
