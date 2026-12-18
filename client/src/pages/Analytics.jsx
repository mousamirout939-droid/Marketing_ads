import { useMemo, useState } from 'react';
import { Calculator, MousePointerClick, Percent, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { compact, money, num, pct, useFetch } from '../lib/app.js';
import { Badge, Button, Card, ErrorState, Field, Input, PageHeader, Select, Skeleton, cx } from '../components/ui.jsx';
import { MiniStat, RangeTabs } from '../components/bits.jsx';
import { BarsChart, ChartTip, TrendChart } from '../components/charts.jsx';
import { ResponsiveContainer, Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Tooltip, LineChart, Line, CartesianGrid } from 'recharts';

const METRICS = [
  ['ctr', 'CTR', 'Click-through rate'],
  ['cpc', 'CPC', 'Cost per click', true],
  ['cpm', 'CPM', 'Cost per 1,000 impressions', true],
  ['cpa', 'CPA', 'Cost per acquisition', true],
  ['cpl', 'CPL', 'Cost per lead', true],
  ['conversionRate', 'CVR', 'Conversion rate'],
  ['roi', 'ROI', 'Return on investment'],
];

export default function Analytics() {
  const [range, setRange] = useState('30d');
  const [channel, setChannel] = useState('all');
  const [metric, setMetric] = useState('ctr');
  const { data, loading, error, refresh } = useFetch(`/analytics?range=${range}&channel=${channel}`, { deps: [range, channel] });

  const radarData = useMemo(() => {
    if (!data) return [];
    const max = Math.max(...data.channels.map((c) => c.impressions), 1);
    return data.channels.map((c) => ({
      channel: c.label,
      efficiency: Math.min(100, c.ctr * 12),
      volume: Math.round((c.impressions / max) * 100),
      return: Math.max(0, Math.min(100, c.roi / 3)),
    }));
  }, [data]);

  if (error) return <><PageHeader title="Analytics" /><ErrorState message={error} onRetry={refresh} /></>;

  const totals = data?.totals;
  const deltas = data?.deltas || {};
  const metricMeta = METRICS.find((m) => m[0] === metric) || METRICS[0];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Analytics"
        subtitle="Every ratio on this page is derived from raw impressions, clicks, spend and revenue records."
        actions={<><Select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-auto"><option value="all">All channels</option>{data?.channels.map((c) => <option key={c.channel} value={c.channel}>{c.fullLabel}</option>)}</Select><RangeTabs value={range} onChange={setRange} /></>}
      />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {METRICS.slice(0, 4).map(([key, label, hint, inverse]) => (
              <Card key={key} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500 dark:text-[#9d95b8]">{label}</p>
                    <p className="mt-1.5 font-display text-[24px] font-semibold">{key === 'ctr' || key === 'roi' || key === 'conversionRate' ? pct(totals[key]) : money(totals[key], 2)}</p>
                  </div>
                  <span className={cx('grid h-8 w-8 place-items-center rounded-lg', inverse ? 'bg-amber-400/15 text-amber-600' : 'bg-iris-500/10 text-iris-600')}>{inverse ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}</span>
                </div>
                <p className="muted mt-2 text-[11px]">{hint} · {deltas[key] > 0 ? '+' : ''}{deltas[key] ?? 0}% vs prior</p>
              </Card>
            ))}
            <Card className="p-4 sm:col-span-2 xl:col-span-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat label="Impressions" value={compact(totals.impressions)} />
                <MiniStat label="Clicks" value={num(totals.clicks)} />
                <MiniStat label="Leads" value={num(totals.leads)} />
                <MiniStat label="Conversions" value={num(totals.conversions)} />
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[15px] font-semibold">{metricMeta[2]} over time</h2>
                  <p className="muted text-[11.5px]">Derived per day from metric aggregates</p>
                </div>
                <div className="flex flex-wrap gap-1 rounded-lg border border-ink-900/[0.08] p-0.5 dark:border-white/10">
                  {METRICS.map(([key, label]) => <button key={key} onClick={() => setMetric(key)} className={cx('rounded-md px-2 py-1 text-[11px] font-semibold', metric === key ? 'bg-iris-500/12 text-iris-700 dark:text-iris-300' : 'text-ink-500 hover:text-ink-800')}>{label}</button>)}
                </div>
              </div>
              <TrendChart data={data.series} series={[{ key: metric, name: metricMeta[1], color: '#7a5aff', money: metricMeta[3] }]} height={300} />
            </Card>

            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Channel efficiency</h2>
              <p className="muted text-[11.5px]">CTR, volume and return indexed to 100</p>
              <div className="mt-2" style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke="rgba(110,100,150,.18)" />
                    <PolarAngleAxis dataKey="channel" tick={{ fontSize: 10, fill: '#8b83a6' }} />
                    <PolarRadiusAxis tick={false} axisLine={false} domain={[0, 100]} />
                    <Radar name="Efficiency" dataKey="efficiency" stroke="#6D4AFF" fill="#6D4AFF" fillOpacity={0.22} />
                    <Radar name="Volume" dataKey="volume" stroke="#2ecb95" fill="#2ecb95" fillOpacity={0.12} />
                    <Radar name="Return" dataKey="return" stroke="#e8a23a" fill="#e8a23a" fillOpacity={0.1} />
                    <Tooltip content={<ChartTip />} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Card className="overflow-hidden">
              <div className="px-5 py-4"><h2 className="font-display text-[15px] font-semibold">Campaign comparison</h2><p className="muted text-[11.5px]">Sorted by spend · click a column header in Campaigns for more views</p></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Campaign</th><th>CPC</th><th>CPM</th><th>CPA</th><th>CPL</th><th>CVR</th><th>ROI</th></tr></thead>
                  <tbody>
                    {data.campaigns.map((c) => (
                      <tr key={c._id}>
                        <td><p className="max-w-[210px] truncate font-semibold">{c.name}</p><p className="muted text-[11px] capitalize">{c.channel}</p></td>
                        <td>{money(c.metrics.cpc, 2)}</td>
                        <td>{money(c.metrics.cpm, 2)}</td>
                        <td>{money(c.metrics.cpa, 2)}</td>
                        <td>{money(c.metrics.cpl, 2)}</td>
                        <td>{pct(c.metrics.conversionRate)}</td>
                        <td className={cx('font-semibold', c.metrics.roi >= 0 ? 'text-mint-600' : 'text-rose-500')}>{pct(c.metrics.roi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <h2 className="font-display text-[15px] font-semibold">Spend vs revenue</h2>
                <BarsChart data={data.channels.map((c) => ({ label: c.label, spend: c.spend, revenue: c.revenue }))} bars={[{ key: 'spend', name: 'Spend', color: '#a287ff', money: true }, { key: 'revenue', name: 'Revenue', color: '#2ecb95', money: true }]} height={220} />
              </Card>
              <RoiCalculator />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function RoiCalculator() {
  const [values, setValues] = useState({ spend: 5000, revenue: 12500, leads: 220, conversions: 88 });
  const set = (key) => (event) => setValues((v) => ({ ...v, [key]: Number(event.target.value) || 0 }));
  const profit = values.revenue - values.spend;
  const roi = values.spend ? (profit / values.spend) * 100 : 0;
  const roas = values.spend ? values.revenue / values.spend : 0;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2"><Calculator className="h-4 w-4 text-iris-600" /><h2 className="font-display text-[15px] font-semibold">ROI calculator</h2></div>
      <p className="muted mt-1 text-[11.5px]">Model a scenario before moving budget.</p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Field label="Spend"><Input type="number" value={values.spend} onChange={set('spend')} /></Field>
        <Field label="Revenue"><Input type="number" value={values.revenue} onChange={set('revenue')} /></Field>
        <Field label="Leads"><Input type="number" value={values.leads} onChange={set('leads')} /></Field>
        <Field label="Conversions"><Input type="number" value={values.conversions} onChange={set('conversions')} /></Field>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className={cx('rounded-xl p-3', roi >= 0 ? 'bg-mint-500/10' : 'bg-rose-500/10')}>
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">ROI</p>
          <p className="font-display text-xl font-semibold">{pct(roi)}</p>
        </div>
        <div className="rounded-xl bg-iris-50 p-3 dark:bg-iris-500/10">
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">ROAS</p>
          <p className="font-display text-xl font-semibold">{roas.toFixed(2)}×</p>
        </div>
        <MiniStat label="Profit" value={money(profit)} tone={profit >= 0 ? 'positive' : 'negative'} />
        <MiniStat label="CPA" value={values.conversions ? money(values.spend / values.conversions, 2) : '—'} />
      </div>
    </Card>
  );
}
