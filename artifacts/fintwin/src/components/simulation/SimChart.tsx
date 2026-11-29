import { memo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SimResult } from '@workspace/core';
import { useLanguage } from '@/context/LanguageContext';
import { formatMoney, formatMonth, formatNumber } from '@/lib/format';

const HEIGHT = 260;

function niceStep(range: number): number {
  if (range <= 0) return 1;
  const raw = range / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

/**
 * Left over each month: now vs. the scenario, for the next 4 months.
 * The y-axis domain only widens while the same scenario is being adjusted
 * (it resets when the scenario changes), so it never jumps mid-drag.
 * The chart instance is never re-mounted; only its data changes.
 */
export const SimChart = memo(function SimChart({ projection, scenario }: { projection: SimResult['projection']; scenario: string }) {
  const { t } = useTranslation();
  const { isRTL, lang } = useLanguage();
  const domainRef = useRef<{ scenario: string; min: number; max: number } | null>(null);

  const values = projection.flatMap((p) => [p.leftover, p.baselineLeftover]);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const step = niceStep((hi - lo) * 1.15 || 100);
  let min = lo < 0 ? Math.floor((lo - step * 0.25) / step) * step : 0;
  let max = Math.ceil((hi + step * 0.25) / step) * step;
  const prev = domainRef.current;
  if (prev && prev.scenario === scenario) {
    // Same scenario: only ever widen, never shrink.
    min = Math.min(min, prev.min);
    max = Math.max(max, prev.max);
  }
  domainRef.current = { scenario, min, max };
  const domain: [number, number] = [min, max];

  // The chart fades in once on first load; lines never re-animate while sliders move.
  const data = projection.map((p) => ({ ...p, label: formatMonth(p.month, lang) }));

  return (
    <div style={{ height: HEIGHT }} className="w-full animate-in fade-in duration-700" dir="ltr">
      <ResponsiveContainer width="100%" height={HEIGHT}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
          <XAxis dataKey="label" reversed={isRTL} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
          <YAxis
            domain={domain}
            allowDataOverflow
            orientation={isRTL ? 'right' : 'left'}
            width={56}
            tickCount={5}
            tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
            tickFormatter={(v: number) => formatNumber(v)}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeOpacity={0.5} />
          <Tooltip
            formatter={(v: number, name: string) => [formatMoney(v), name]}
            contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12, color: 'hsl(var(--foreground))' }}
            labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey="baselineLeftover"
            name={t('simPage.chart.now')}
            stroke="hsl(var(--muted-foreground))"
            strokeDasharray="5 4"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="leftover"
            name={t('simPage.chart.scenario')}
            stroke="hsl(var(--primary))"
            strokeWidth={2.5}
            dot={{ r: 3 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
});
