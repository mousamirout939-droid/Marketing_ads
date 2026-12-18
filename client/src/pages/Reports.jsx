import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { errorMessage, http, money, num, pct, useFetch, dateShort } from '../lib/app.js';
import { Badge, Button, Card, PageHeader, Progress, Select, Skeleton, useToast } from '../components/ui.jsx';
import { RangeTabs } from '../components/bits.jsx';
import { TrendChart } from '../components/charts.jsx';

export default function Reports() {
  const toast = useToast();
  const [range, setRange] = useState('30d');
  const [channel, setChannel] = useState('all');
  const [busy, setBusy] = useState('');
  const summary = useFetch(`/reports/summary?range=${range}`, { deps: [range] });
  const dashboard = useFetch(`/dashboard?range=${range}`, { deps: [range] });

  const download = async (format) => {
    setBusy(format);
    try {
      const response = await http.get(`/reports/export?format=${format}&range=${range}&channel=${channel}`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data]));
      const disposition = response.headers['content-disposition'] || '';
      const filename = disposition.match(/filename="(.+)"/)?.[1] || `orbit-report.${format}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`${format.toUpperCase()} report downloaded.`);
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  const kpis = dashboard.data?.kpis;

  return (
    <div className="animate-fade-up">
      <PageHeader title="Reports" subtitle="Download a board-ready summary for any date range. Server-generated from workspace metrics." actions={<RangeTabs value={range} onChange={setRange} />} />

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[16px] font-semibold">Performance report</h2>
                <p className="muted mt-1 text-[12px]">
                  {summary.data ? `${dateShort(summary.data.range.start)} — ${dateShort(summary.data.range.end)} · health ${summary.data.healthScore}/100` : 'Loading range…'}
                </p>
              </div>
              <Badge tone="mint">Live from MongoDB</Badge>
            </div>

            {!kpis ? <div className="mt-4 space-y-2"><Skeleton className="h-24" /><Skeleton className="h-40" /></div> : (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[['Spend', money(kpis.spend)], ['Revenue', money(kpis.revenue)], ['ROI', pct(kpis.roi)], ['Clicks', num(kpis.clicks)], ['Leads', num(kpis.leads)], ['Conversions', num(kpis.conversions)]].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-ink-900/[0.06] px-3 py-2.5 dark:border-white/[0.07]">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-500">{label}</p>
                      <p className="mt-0.5 font-display text-[17px] font-semibold">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl border border-ink-900/[0.06] p-3 dark:border-white/[0.07]">
                  <p className="mb-2 text-[12px] font-semibold">Spend and revenue in this range</p>
                  <TrendChart data={dashboard.data.series} series={[{ key: 'revenue', name: 'Revenue', color: '#2ecb95', money: true }, { key: 'spend', name: 'Spend', color: '#7a5aff', money: true }]} height={200} />
                </div>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-[15px] font-semibold">What’s inside each export</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                [FileText, 'PDF', 'Branded KPI summary, campaign table and channel comparison.'],
                [FileSpreadsheet, 'Excel', 'Four worksheets: summary, daily metrics, channels, campaigns.'],
                [Download, 'CSV', 'Plain tabular data for BI tools and spreadsheets.'],
              ].map(([Icon, title, body]) => (
                <div key={title} className="rounded-xl border border-ink-900/[0.06] p-3 dark:border-white/[0.07]">
                  <Icon className="h-4 w-4 text-iris-600" />
                  <p className="mt-2 text-[12.5px] font-semibold">{title}</p>
                  <p className="muted mt-0.5 text-[11px] leading-relaxed">{body}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-display text-[15px] font-semibold">Generate</h2>
            <p className="muted mt-1 text-[11.5px]">Choose a channel before exporting if you only need one.</p>
            <label className="label mt-4">Channel scope</label>
            <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="all">All channels</option>
              {['google', 'facebook', 'instagram', 'linkedin', 'youtube', 'email'].map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <div className="mt-3 space-y-2">
              <Button className="w-full justify-start" onClick={() => download('pdf')} loading={busy === 'pdf'}><FileText className="h-4 w-4" /> Download PDF</Button>
              <Button variant="ghost" className="w-full justify-start" onClick={() => download('xlsx')} loading={busy === 'xlsx'}><FileSpreadsheet className="h-4 w-4" /> Download Excel</Button>
              <Button variant="ghost" className="w-full justify-start" onClick={() => download('csv')} loading={busy === 'csv'}><Download className="h-4 w-4" /> Download CSV</Button>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-iris-50 p-3 text-[11px] leading-relaxed text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Exports are scoped to your signed-in workspace and never include another account’s data.
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-[15px] font-semibold">Automated checks</h2>
            {summary.data ? (
              <div className="mt-3 space-y-2 text-[12px]">
                {[['Critical issues', summary.data.summary.critical], ['Warnings', summary.data.summary.warnings], ['Opportunities', summary.data.summary.opportunities]].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between"><span className="muted">{label}</span><span className="font-semibold">{value}</span></div>
                ))}
                <div className="pt-1">
                  <div className="flex justify-between text-[11px]"><span className="muted">Health score</span><span>{summary.data.healthScore}%</span></div>
                  <Progress className="mt-1" value={summary.data.healthScore} tone={summary.data.healthScore > 70 ? 'mint' : 'amber'} />
                </div>
              </div>
            ) : <Skeleton className="mt-3 h-24" />}
          </Card>
        </div>
      </div>
    </div>
  );
}
