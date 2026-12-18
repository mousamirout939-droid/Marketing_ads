import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Lightbulb, Sparkles, TrendingUp } from 'lucide-react';
import { money, useFetch, dateShort } from '../lib/app.js';
import { Badge, Button, Card, ErrorState, PageHeader, Skeleton, cx } from '../components/ui.jsx';
import { RangeTabs } from '../components/bits.jsx';

const TONE = { critical: 'rose', warning: 'amber', opportunity: 'mint', positive: 'iris' };
const ICON = { critical: AlertTriangle, warning: AlertTriangle, opportunity: TrendingUp, positive: Sparkles };

export default function Insights() {
  const [range, setRange] = useState('30d');
  const { data, loading, error, refresh } = useFetch(`/insights?range=${range}`, { deps: [range] });

  if (error) return <><PageHeader title="Smart insights" /><ErrorState message={error} onRetry={refresh} /></>;

  return (
    <div className="animate-fade-up">
      <PageHeader title="Smart insights" subtitle="Rule-based recommendations generated from your own campaign, budget and lead records." actions={<RangeTabs value={range} onChange={setRange} />} />

      {loading && !data ? <div className="grid gap-3 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32" />)}</div> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Account health</p>
              <div className="mt-1 flex items-end justify-between">
                <p className="font-display text-[28px] font-semibold">{data.healthScore}<span className="text-[13px] font-normal text-ink-500">/100</span></p>
                <Badge tone={data.healthScore > 75 ? 'mint' : data.healthScore > 50 ? 'amber' : 'rose'}>{data.healthScore > 75 ? 'Healthy' : data.healthScore > 50 ? 'Needs attention' : 'At risk'}</Badge>
              </div>
            </Card>
            {[['Critical', data.summary.critical, 'rose'], ['Warnings', data.summary.warnings, 'amber'], ['Opportunities', data.summary.opportunities, 'mint']].map(([label, value, tone]) => (
              <Card key={label} className="p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{label}</p><p className={cx('mt-1 font-display text-[28px] font-semibold', tone === 'rose' ? 'text-rose-500' : tone === 'amber' ? 'text-amber-600' : 'text-mint-600')}>{value}</p></Card>
            ))}
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {data.insights.length === 0 && <Card className="p-8 text-center lg:col-span-2"><Lightbulb className="mx-auto h-6 w-6 text-iris-500" /><p className="mt-2 font-semibold">No issues detected in this range</p><p className="muted mt-1 text-[12.5px]">Add more metric records or widen the date range to give the rules something to work with.</p></Card>}
            {data.insights.map((insight) => {
              const Icon = ICON[insight.severity] || Lightbulb;
              return (
                <Card key={insight.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', insight.severity === 'critical' ? 'bg-rose-500/10 text-rose-500' : insight.severity === 'warning' ? 'bg-amber-400/15 text-amber-600' : insight.severity === 'opportunity' ? 'bg-mint-500/10 text-mint-600' : 'bg-iris-500/10 text-iris-600')}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold leading-snug">{insight.title}</p>
                        <Badge tone={TONE[insight.severity]}>{insight.severity}</Badge>
                        <Badge tone="slate">{insight.type}</Badge>
                      </div>
                      <p className="muted mt-1 text-[12.5px] leading-relaxed">{insight.description}</p>
                      <div className="mt-2.5 rounded-lg bg-iris-50 px-3 py-2 text-[12px] leading-relaxed text-iris-900 dark:bg-iris-500/10 dark:text-iris-100">
                        <strong className="font-semibold">Next step: </strong>{insight.recommendation}
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-500 dark:text-[#8b83a6]">
                        {insight.metricLabel && <span>{insight.metricLabel}: <strong className="text-ink-700 dark:text-white">{insight.metricValue}</strong></span>}
                        {insight.impact > 0 && <span>Monthly impact: <strong className="text-ink-700 dark:text-white">{money(insight.impact)}</strong></span>}
                        {insight.campaignId && <Link to="/app/campaigns" className="font-semibold text-iris-700 hover:underline dark:text-iris-300">Open campaign</Link>}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[12.5px] font-semibold">How these recommendations work</p>
              <p className="muted mt-0.5 text-[11.5px]">{data.dataSource} · estimated recoverable spend {money(data.summary.totalPotential)} · generated {dateShort(data.generatedAt)}</p>
            </div>
            <Link to="/app/reports"><Button variant="ghost">Export this analysis <ArrowRight className="h-4 w-4" /></Button></Link>
          </Card>
        </>
      )}
    </div>
  );
}
