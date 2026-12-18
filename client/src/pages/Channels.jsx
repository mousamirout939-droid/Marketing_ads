import { useState } from 'react';
import { CheckCircle2, Plug, Radar, XCircle } from 'lucide-react';
import { money, num, pct, useFetch, dateShort } from '../lib/app.js';
import { Badge, Card, ErrorState, PageHeader, Skeleton, cx } from '../components/ui.jsx';
import { RangeTabs } from '../components/bits.jsx';
import { BarsChart } from '../components/charts.jsx';

export default function Channels() {
  const [range, setRange] = useState('30d');
  const { data, loading, error, refresh } = useFetch(`/channels?range=${range}`, { deps: [range] });

  if (error) return <><PageHeader title="Marketing channels" /><ErrorState message={error} onRetry={refresh} /></>;

  const best = data?.channels?.reduce((a, b) => (b.roi > (a?.roi ?? -Infinity) ? b : a), null);

  return (
    <div className="animate-fade-up">
      <PageHeader title="Marketing channels" subtitle="Compare efficiency across Google, Meta, LinkedIn, YouTube and email. Numbers come from workspace metrics, not live ad APIs." actions={<RangeTabs value={range} onChange={setRange} />} />

      {loading && !data ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48" />)}</div> : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.channels.map((channel) => (
              <Card key={channel.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `${channel.color}22`, border: `1px solid ${channel.color}55` }}>
                      <span className="h-3 w-3 rounded-full" style={{ background: channel.color }} />
                    </span>
                    <div>
                      <p className="font-semibold">{channel.fullLabel}</p>
                      <p className="muted text-[11px]">{channel.campaigns} campaigns · {channel.activeCampaigns} active</p>
                    </div>
                  </div>
                  {best?.id === channel.id && <Badge tone="mint" dot>Best ROI</Badge>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-ink-900/[0.03] py-1.5 dark:bg-white/[0.04]"><p className="text-[10px] uppercase text-ink-500">Spend</p><p className="text-[12.5px] font-semibold">{money(channel.spend)}</p></div>
                  <div className="rounded-lg bg-ink-900/[0.03] py-1.5 dark:bg-white/[0.04]"><p className="text-[10px] uppercase text-ink-500">Leads</p><p className="text-[12.5px] font-semibold">{num(channel.leads)}</p></div>
                  <div className={cx('rounded-lg py-1.5', channel.roi >= 0 ? 'bg-mint-500/10' : 'bg-rose-500/10')}><p className="text-[10px] uppercase text-ink-500">ROI</p><p className={cx('text-[12.5px] font-semibold', channel.roi < 0 && 'text-rose-500')}>{pct(channel.roi)}</p></div>
                </div>
                <div className="mt-3 space-y-1.5 text-[11.5px]">
                  <div className="flex justify-between"><span className="muted">CTR</span><span className="font-medium">{pct(channel.ctr, 2)}</span></div>
                  <div className="flex justify-between"><span className="muted">CPC</span><span className="font-medium">{money(channel.cpc, 2)}</span></div>
                  <div className="flex justify-between"><span className="muted">CPA</span><span className="font-medium">{money(channel.cpa, 2)}</span></div>
                  <div className="flex justify-between"><span className="muted">Conversions</span><span className="font-medium">{num(channel.conversions)}</span></div>
                </div>
                <div className="mt-3 border-t border-ink-900/[0.05] pt-2.5 dark:border-white/[0.06]">
                  <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-ink-500 dark:text-[#8b83a6]">
                    {channel.integration.connected ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-mint-500" /> : <XCircle className="mt-0.5 h-3 w-3 shrink-0 opacity-60" />}
                    {channel.integration.note}
                  </p>
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Spend vs revenue by channel</h2>
              <BarsChart data={data.channels.map((c) => ({ label: c.label, spend: c.spend, revenue: c.revenue }))} bars={[{ key: 'spend', name: 'Spend', color: '#a287ff', money: true }, { key: 'revenue', name: 'Revenue', color: '#2ecb95', money: true }]} height={280} />
            </Card>
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Integration readiness</h2>
              <p className="muted mt-1 text-[11.5px]">Google Ads and Meta Ads adapters are scaffolded but disabled. No external request is made.</p>
              <div className="mt-3 space-y-2.5">
                {Object.entries(data.integrations).filter(([key]) => key !== 'note').map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between rounded-xl border border-ink-900/[0.06] px-3 py-2.5 dark:border-white/[0.07]">
                    <div className="flex items-center gap-2"><Plug className="h-3.5 w-3.5 text-ink-500" /><span className="text-[12.5px] font-medium capitalize">{key.replace(/([A-Z])/g, ' $1')}</span></div>
                    <Badge tone={value === 'not_connected' ? 'slate' : 'amber'}>{value.replace('_', ' ')}</Badge>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl bg-iris-50 p-3 text-[11.5px] leading-relaxed text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">
                <Radar className="mb-1 h-3.5 w-3.5" /> {data.integrations.note}
              </div>
            </Card>
          </div>
          <p className="muted mt-3 text-[11px]">Range {dateShort(data.range.start)} — {dateShort(data.range.end)}</p>
        </>
      )}
    </div>
  );
}
