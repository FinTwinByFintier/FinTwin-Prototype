import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ProjectionMonth } from '@workspace/core';
import { useLanguage } from '@/context/LanguageContext';
import { formatMoney, formatMonth, formatNumber } from '@/lib/format';

/** Round an axis maximum up to a readable step so the axis stays stable. */
function niceMax(v: number): number {
  if (v <= 0) return 100;
  const mag = 10 ** Math.floor(Math.log10(v));
  const step = mag / 2;
  return Math.ceil((v * 1.1) / step) * step;
}

/** 4-month cash-flow chart from the API's flat projection (income vs expense). */
export function CashFlowChart({ projection, className }: { projection: ProjectionMonth[]; className?: string }) {
  const { t } = useTranslation();
  const { lang, isRTL } = useLanguage();
  // Animate only on first load.
  const [animate, setAnimate] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setAnimate(false), 1200);
    return () => window.clearTimeout(id);
  }, []);

  const data = useMemo(
    () => projection.map((p) => ({ label: formatMonth(p.month, lang), income: p.income, expense: p.expense })),
    [projection, lang],
  );
  const max = useMemo(() => niceMax(Math.max(0, ...projection.flatMap((p) => [p.income, p.expense]))), [projection]);

  return (
    <div className={className ?? 'h-56 w-full'} role="img" aria-label={t('dash.chart.aria')} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" reversed={isRTL} tickLine={false} axisLine={false} tick={{ fontSize: 13, fill: 'hsl(var(--foreground))' }} />
          <YAxis
            orientation={isRTL ? 'right' : 'left'}
            domain={[0, max]}
            ticks={[0, max / 3, (2 * max) / 3, max]}
            allowDataOverflow
            tickLine={false}
            axisLine={false}
            width={60}
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
            tickFormatter={(v: number) => formatNumber(v)}
          />
          <Tooltip
            cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }}
            contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12, color: 'hsl(var(--foreground))' }}
            formatter={(value: number, name: string) => [formatMoney(value), name === 'income' ? t('dash.chart.income') : t('dash.chart.expense')]}
          />
          <Bar dataKey="income" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} isAnimationActive={animate} maxBarSize={56} />
          <Bar dataKey="expense" fill="hsl(var(--muted-foreground))" fillOpacity={0.35} radius={[6, 6, 0, 0]} isAnimationActive={animate} maxBarSize={56} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
