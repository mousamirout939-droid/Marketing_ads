import { Card, cx } from './ui.jsx';
import { compact, money, num, pct } from '../lib/app.js';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { MiniLine } from './charts.jsx';

const RANGES = [
  ['today', 'Today'],
  ['7d', '7 days'],
  ['30d', '30 days'],
  ['90d', '90 days'],
];

export function RangeTabs({ value, onChange, className = '' }) {
  return (
    <div className={cx('inline-flex rounded-xl border border-ink-900/[0.08] bg-white p-1 dark:border-white/10 dark:bg-white/[0.04]', className)}>
      {RANGES.map(([key, label]) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={cx(
            'rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition',
            value === key ? 'bg-ink-800 text-white dark:bg-white dark:text-ink-900' : 'text-ink-500 hover:text-ink-800 dark:hover:text-white'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function StatCard({ label, value, delta, icon: Icon, hint, spark, moneyValue = false, tone = 'iris', goodDown = false }) {
  const up = delta > 0;
  const flat = !delta || Math.abs(delta) < 0.05;
  const positive = goodDown ? !up : up;
  const accent = tone === 'mint' ? 'from-mint-400 to-[#1fa8ff]' : tone === 'amber' ? 'from-amber-400 to-coral-500' : 'from-iris-500 to-[#c04bff]';
  return (
    <Card className="group relative overflow-hidden p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift">
      <span className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${accent} opacity-80`} aria-hidden="true" />
      <span className={`pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-gradient-to-br ${accent} opacity-[0.10] blur-2xl transition-opacity duration-200 group-hover:opacity-25`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-500 dark:text-[#9d95b8]">{label}</p>
          <p className="mt-1.5 font-display text-[24px] font-semibold leading-none tracking-tight">
            {moneyValue ? money(value) : typeof value === 'number' ? num(value) : value}
          </p>
        </div>
        {Icon && (
          <span
            className={cx(
              'grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-[0_1px_0_rgba(255,255,255,.4)_inset,0_10px_18px_-10px_rgba(90,53,230,.85)]',
              accent
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className={cx('inline-flex items-center gap-1 text-[11.5px] font-semibold', flat ? 'text-ink-500' : positive ? 'text-mint-600' : 'text-rose-500')}>
          {flat ? <Minus className="h-3 w-3" /> : up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {flat ? 'No change' : `${Math.abs(delta).toFixed(1)}%`}
          <span className="font-normal text-ink-500/70 dark:text-[#8b83a6]">vs prior period</span>
        </p>
        {spark && <div className="w-20 shrink-0 opacity-80"><MiniLine data={spark} color={tone === 'mint' ? '#2ecb95' : '#7a5aff'} /></div>}
      </div>
      {hint && <p className="muted mt-1 text-[11px]">{hint}</p>}
    </Card>
  );
}

export function MiniStat({ label, value, tone = 'default' }) {
  return (
    <div className="rounded-xl border border-ink-900/[0.06] px-3 py-2.5 dark:border-white/[0.07]">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-500 dark:text-[#9d95b8]">{label}</p>
      <p className={cx('mt-1 font-display text-[17px] font-semibold', tone === 'negative' ? 'text-rose-500' : tone === 'positive' ? 'text-mint-600' : '')}>{value}</p>
    </div>
  );
}

export function formatMetric(key, value) {
  if (['spend', 'revenue', 'cpc', 'cpm', 'cpa', 'cpl', 'profit'].includes(key)) return money(value, 2);
  if (['ctr', 'roi', 'conversionRate', 'leadRate'].includes(key)) return pct(value);
  if (key === 'roas') return `${Number(value || 0).toFixed(2)}×`;
  return compact(value);
}
