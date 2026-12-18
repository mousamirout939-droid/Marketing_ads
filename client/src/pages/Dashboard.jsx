import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Eye, MousePointerClick, Percent, Target, TrendingUp, Users, Wallet, Zap } from 'lucide-react';
import { useFetch, money, compact, num, pct, dateShort, timeAgo } from '../lib/app.js';
import { Badge, Button, Card, ErrorState, PageHeader, Progress, Skeleton, cx } from '../components/ui.jsx';
import { RangeTabs, StatCard } from '../components/bits.jsx';
import { BarsChart, ChannelMix, TrendChart } from '../components/charts.jsx';

export default function Dashboard() {
  const [range, setRange] = useState('30d');
  const { data, loading, error, refresh } = useFetch(`/dashboard?range=${range}`, { deps: [range] });
  const [metric, setMetric] = useState('revenue');

  if (error) return <><PageHeader title="Dashboard" subtitle="Your campaign performance at a glance." /><ErrorState message={error} onRetry={refresh} /></>;

  const kpis = data?.kpis;
  const delta = data?.deltas || {};
  const spark = data?.sparkline || [];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Campaign control room"
        subtitle={data ? `${dateShort(data.range.start)} — ${dateShort(data.range.end)} · ${data.campaigns.total} campaigns · calculated from ${num(kpis.impressions)} impressions` : 'Loading your workspace metrics…'}
        actions={
          <>
            <RangeTabs value={range} onChange={setRange} />
            <Link to="/app/campaigns" className="btn-primary">Manage campaigns <ArrowRight className="h-4 w-4" /></Link>
          </>
        }
      />

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[112px]" />)}</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Marketing spend" value={kpis.spend} moneyValue delta={delta.spend} icon={Wallet} goodDown spark={spark.slice(-14)} hint={`${data.budget.utilization}% of allocated budget`} />
            <StatCard label="Revenue" value={kpis.revenue} moneyValue delta={delta.revenue} icon={TrendingUp} tone="mint" spark={spark.slice(-14)} hint={`${money(kpis.profit)} profit`} />
            <StatCard label="ROI" value={pct(kpis.roi)} delta={delta.roi} icon={Percent} hint={`ROAS ${kpis.roas}×`} />
            <StatCard label="Leads" value={kpis.leads} delta={delta.leads} icon={Users} tone="mint" hint={`${kpis.conversionRate}% conversion rate`} />
            <StatCard label="Active campaigns" value={data.campaigns.active} icon={Zap} hint={`${data.campaigns.paused} paused · ${data.campaigns.draft} draft`} />
            <StatCard label="Impressions" value={kpis.impressions} delta={delta.impressions} icon={Eye} hint={`${num(kpis.clicks)} clicks`} />
            <StatCard label="Clicks & CTR" value={kpis.clicks} delta={delta.clicks} icon={MousePointerClick} hint={`CTR ${kpis.ctr}% · CPC ${money(kpis.cpc, 2)}`} goodDown />
            <StatCard label="Conversions" value={kpis.conversions} delta={delta.conversions} icon={Target} tone="mint" hint={`CPA ${money(kpis.cpa, 2)} · CPL ${money(kpis.cpl, 2)}`} />
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[15px] font-semibold">Performance trend</h2>
                  <p className="muted text-[11.5px]">Daily aggregates from campaign metric records</p>
                </div>
                <div className="inline-flex rounded-lg border border-ink-900/[0.08] p-0.5 dark:border-white/10">
                  {[['revenue', 'Revenue'], ['spend', 'Spend'], ['clicks', 'Clicks'], ['leads', 'Leads']].map(([key, label]) => (
                    <button key={key} onClick={() => setMetric(key)} className={cx('rounded-md px-2 py-1 text-[11px] font-semibold', metric === key ? 'bg-iris-500/12 text-iris-700 dark:text-iris-300' : 'text-ink-500')}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <TrendChart data={data.series} series={[{ key: metric, name: metric === 'revenue' || metric === 'spend' ? metric[0].toUpperCase() + metric.slice(1) : metric[0].toUpperCase() + metric.slice(1), color: '#7a5aff', money: metric === 'revenue' || metric === 'spend' }]} height={268} />
            </Card>

            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Funnel</h2>
              <p className="muted text-[11.5px]">Impression → click → lead → conversion</p>
              <div className="mt-4 space-y-3.5">
                {data.funnel.map((step) => (
                  <div key={step.stage}>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium">{step.stage}</span>
                      <span className="muted">{num(step.value)} · {step.rate}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-900/[0.06] dark:bg-white/10">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(2, step.rate)}%`, background: step.color }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-iris-50 p-3 dark:bg-iris-500/10">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500 dark:text-iris-200">ROAS</p>
                  <p className="font-display text-lg font-semibold">{kpis.roas}×</p>
                </div>
                <div className="rounded-xl bg-mint-500/10 p-3">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500 dark:text-mint-200">CVR</p>
                  <p className="font-display text-lg font-semibold">{pct(kpis.conversionRate)}</p>
                </div>
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_1fr_1fr]">
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold">Spend by channel</h2>
                <Link to="/app/channels" className="text-[11.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300">Compare</Link>
              </div>
              <ChannelMix data={data.channels.filter((c) => c.spend > 0)} height={236} />
            </Card>

            <Card className="p-5 xl:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-[15px] font-semibold">Campaign performance</h2>
                  <p className="muted text-[11.5px]">Spend vs revenue for the selected range</p>
                </div>
                <Link to="/app/campaigns" className="text-[11.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300">All campaigns</Link>
              </div>
              <BarsChart
                data={data.campaignPerformance.map((c) => ({ label: c.name.length > 18 ? `${c.name.slice(0, 17)}…` : c.name, spend: c.metrics.spend, revenue: c.metrics.revenue }))}
                bars={[{ key: 'spend', name: 'Spend', color: '#a287ff', money: true }, { key: 'revenue', name: 'Revenue', color: '#2ecb95', money: true }]}
                height={252}
              />
            </Card>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4">
                <h2 className="font-display text-[15px] font-semibold">Top campaigns by ROI</h2>
                <Badge tone="mint" dot>Live data</Badge>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Campaign</th><th>Spend</th><th>Conversions</th><th>ROI</th><th>Budget used</th></tr></thead>
                  <tbody>
                    {data.topCampaigns.map((campaign) => {
                      const used = campaign.totalBudget ? Math.round((campaign.metrics.spend / campaign.totalBudget) * 100) : 0;
                      return (
                        <tr key={campaign._id}>
                          <td>
                            <p className="font-semibold">{campaign.name}</p>
                            <p className="muted text-[11px] capitalize">{campaign.channel} · {campaign.status}</p>
                          </td>
                          <td>{money(campaign.metrics.spend)}</td>
                          <td>{num(campaign.metrics.conversions)}</td>
                          <td className={campaign.metrics.roi >= 0 ? 'font-semibold text-mint-600' : 'font-semibold text-rose-500'}>{pct(campaign.metrics.roi)}</td>
                          <td className="w-36">
                            <div className="flex items-center gap-2">
                              <Progress value={used} tone={used > 95 ? 'rose' : used > 80 ? 'amber' : 'iris'} />
                              <span className="muted text-[11px]">{used}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[15px] font-semibold">Budget health</h2>
                  <Link to="/app/budgets" className="text-[11.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300">Open</Link>
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <p className="font-display text-[26px] font-semibold">{money(data.budget.remaining)}</p>
                    <p className="muted text-[11.5px]">remaining of {money(data.budget.allocated)} allocated</p>
                  </div>
                  <Badge tone={data.budget.utilization > 90 ? 'rose' : data.budget.utilization > 70 ? 'amber' : 'mint'}>{data.budget.utilization}% used</Badge>
                </div>
                <Progress className="mt-3" value={data.budget.utilization} tone={data.budget.utilization > 90 ? 'rose' : 'iris'} />
              </Card>

              <Card className="overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4">
                  <h2 className="font-display text-[15px] font-semibold">Newest leads</h2>
                  <Link to="/app/leads" className="text-[11.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300">Pipeline</Link>
                </div>
                <div className="divide-y divide-ink-900/[0.05] dark:divide-white/[0.06]">
                  {data.recentLeads.length === 0 && <p className="muted px-5 pb-5 text-[12.5px]">No leads yet. Add one from Lead Management.</p>}
                  {data.recentLeads.map((lead) => (
                    <div key={lead._id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold">{lead.name}</p>
                        <p className="muted truncate text-[11px]">{lead.company || lead.email || 'No company'} · {timeAgo(lead.createdAt)}</p>
                      </div>
                      <Badge tone={lead.status === 'won' ? 'mint' : lead.status === 'lost' ? 'rose' : 'iris'}>{lead.status}</Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
