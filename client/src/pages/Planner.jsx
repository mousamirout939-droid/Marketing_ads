import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CircleAlert,
  Info,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import { CHANNEL_META, errorMessage, http, money, num, pct, useAuth, useFetch } from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';
import { ForecastChart } from '../components/charts.jsx';

const CHANNELS = Object.keys(CHANNEL_META);
const LOOKBACKS = [14, 30, 60, 90];
const HORIZONS = [14, 30, 60, 90];

function TrendPill({ trend }) {
  const dir = trend?.direction || 'flat';
  const Icon = dir === 'up' ? TrendingUp : dir === 'down' ? TrendingDown : Minus;
  const tone = dir === 'up' ? 'text-mint-600 dark:text-mint-400' : dir === 'down' ? 'text-rose-500' : 'text-ink-500';
  return (
    <span className={cx('inline-flex items-center gap-1 text-[11.5px] font-semibold', tone)}>
      <Icon className="h-3.5 w-3.5" />
      {dir === 'flat' ? 'Flat' : `${dir === 'up' ? '+' : ''}${trend.monthlyChangePct}% / month`}
    </span>
  );
}

function DeltaChip({ value, moneyValue = false, digits = 0, suffix = '', goodDown = false }) {
  const flat = Math.abs(value) < (moneyValue ? 0.5 : 0.05);
  const positive = goodDown ? value < 0 : value > 0;
  const text = moneyValue ? money(Math.abs(value)) : `${Math.abs(value).toFixed(digits)}${suffix}`;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cx(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
        flat ? 'bg-ink-900/[0.05] text-ink-500 dark:bg-white/10 dark:text-[#a49dc0]' : positive ? 'bg-mint-500/12 text-mint-700 dark:text-mint-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
      )}
    >
      <Icon className="h-3 w-3" />
      {flat ? 'No change' : `${value > 0 ? '+' : '−'}${text}`}
    </span>
  );
}

function ForecastKpi({ label, value, hint, delta, tone = 'iris' }) {
  const accent = tone === 'mint' ? 'from-mint-400 to-[#1fa8ff]' : tone === 'amber' ? 'from-amber-400 to-coral-500' : 'from-iris-500 to-[#c04bff]';
  return (
    <Card className="relative overflow-hidden p-4">
      <span className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${accent} opacity-80`} aria-hidden="true" />
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500 dark:text-[#9d95b8]">{label}</p>
      <p className="mt-1.5 font-display text-[24px] font-semibold leading-none tracking-tight">{value}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {typeof delta === 'number' && <DeltaChip value={delta} suffix="%" digits={1} />}
        {hint && <span className="text-[11px] text-ink-500 dark:text-[#8f87aa]">{hint}</span>}
      </div>
    </Card>
  );
}

const emptyShift = (from = '', to = '') => ({ from, to, amount: '500' });

export default function Planner() {
  const { user } = useAuth();
  const toast = useToast();
  const canApply = ['owner', 'admin', 'manager'].includes(user?.role);

  const [lookback, setLookback] = useState(30);
  const [horizon, setHorizon] = useState(30);
  const forecast = useFetch(`/forecast?lookback=${lookback}&horizon=${horizon}`, { deps: [lookback, horizon] });
  const channelsRes = useFetch('/channels?range=30d');

  const [shifts, setShifts] = useState([]);
  const [sim, setSim] = useState(null);
  const [simError, setSimError] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const reqId = useRef(0);

  const channelBudgets = useMemo(() => {
    const out = {};
    for (const ch of channelsRes.data?.channels || []) {
      out[ch.id] = {
        budget: (ch.campaignList || []).reduce((sum, c) => sum + (c.totalBudget || 0), 0),
        spend: ch.spend || 0,
        revenue: ch.revenue || 0,
      };
    }
    return out;
  }, [channelsRes.data]);

  // Seed one sensible shift once: weakest-ROI channel → strongest-ROI channel.
  useEffect(() => {
    if (seeded || !channelsRes.data || !forecast.data) return;
    const ranked = CHANNELS.map((id) => {
      const row = channelBudgets[id] || { budget: 0, spend: 0, revenue: 0 };
      return { id, ...row, roi: row.spend > 0 ? (row.revenue - row.spend) / row.spend : -Infinity };
    }).filter((c) => c.budget >= 50);
    setSeeded(true);
    if (ranked.length < 2) return;
    const byRoi = [...ranked].sort((a, b) => a.roi - b.roi);
    const from = byRoi[0];
    const to = [...byRoi].reverse().find((c) => c.id !== from.id && Number.isFinite(c.roi));
    if (!to) return;
    const raw = Math.min(500, from.budget * 0.2);
    const amount = Math.max(50, Math.round(raw / 50) * 50);
    setShifts([{ from: from.id, to: to.id, amount: String(amount) }]);
  }, [channelsRes.data, forecast.data, channelBudgets, seeded]);

  const validShifts = useMemo(
    () =>
      shifts
        .map((s) => ({ from: s.from, to: s.to, amount: Number(s.amount) }))
        .filter((s) => s.from && s.to && s.from !== s.to && Number.isFinite(s.amount) && s.amount > 0),
    [shifts]
  );
  const shiftsKey = JSON.stringify(validShifts);

  const runSimulation = useCallback(async () => {
    const list = JSON.parse(shiftsKey);
    if (!list.length) {
      setSim(null);
      setSimError('');
      return;
    }
    const id = ++reqId.current;
    setSimLoading(true);
    setSimError('');
    try {
      const { data } = await http.post('/forecast/simulate', { lookback, shifts: list });
      if (id === reqId.current) setSim(data);
    } catch (e) {
      if (id === reqId.current) {
        setSim(null);
        setSimError(errorMessage(e));
      }
    } finally {
      if (id === reqId.current) setSimLoading(false);
    }
  }, [shiftsKey, lookback]);

  useEffect(() => {
    const timer = setTimeout(runSimulation, 350);
    return () => clearTimeout(timer);
  }, [runSimulation]);

  const refreshAll = () => {
    forecast.refresh();
    channelsRes.refresh();
  };

  const updateShift = (index, patch) => setShifts((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const addShift = () => {
    const used = new Set(shifts.flatMap((s) => [s.from, s.to]));
    const from = CHANNELS.find((c) => !used.has(c)) || CHANNELS[0];
    const to = CHANNELS.find((c) => c !== from && !used.has(c)) || CHANNELS.find((c) => c !== from);
    setShifts((rows) => [...rows, emptyShift(from, to)]);
  };
  const removeShift = (index) => setShifts((rows) => rows.filter((_, i) => i !== index));

  const applyShift = async () => {
    setApplying(true);
    try {
      const { data } = await http.post('/forecast/apply', { lookback, shifts: validShifts });
      const moved = money(data.movedTotal);
      toast(`Applied: ${moved} moved across ${data.changes.length} campaign budget${data.changes.length === 1 ? '' : 's'}.`, 'success');
      setConfirmOpen(false);
      setShifts([]);
      setSim(null);
      setSeeded(true);
      refreshAll();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setApplying(false);
    }
  };

  const data = forecast.data;
  const chartRows = useMemo(
    () =>
      (data?.daily || []).map((d) => ({
        ...d,
        band: d.kind === 'forecast' ? [d.revenueLower, d.revenueUpper] : null,
      })),
    [data]
  );

  const channelLabel = (id) => CHANNEL_META[id]?.label || id;
  const hasData = Boolean(data?.hasData);

  return (
    <div>
      <PageHeader
        title="Planner & forecast"
        subtitle="Project next month's revenue, spend and leads from recent history, then test budget moves before committing them."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">History</span>
              <Select value={lookback} onChange={(e) => setLookback(Number(e.target.value))} aria-label="History window" className="h-9 w-[112px] py-1.5 text-[12.5px]">
                {LOOKBACKS.map((d) => (
                  <option key={d} value={d}>{d} days</option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">Forecast</span>
              <Select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} aria-label="Forecast horizon" className="h-9 w-[132px] py-1.5 text-[12.5px]">
                {HORIZONS.map((d) => (
                  <option key={d} value={d}>{d} days ahead</option>
                ))}
              </Select>
            </label>
            <Button variant="secondary" className="h-9 w-9 px-0" onClick={refreshAll} loading={forecast.loading && !data} aria-label="Refresh forecast" title="Refresh forecast data" data-testid="planner-refresh">
              {!(forecast.loading && !data) && <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
        }
      />

      {forecast.error && <ErrorState message={forecast.error} onRetry={forecast.refresh} />}
      {forecast.loading && !data && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[118px]" />)}
          </div>
          <Skeleton className="h-[380px]" />
        </div>
      )}

      {data && !hasData && (
        <EmptyState
          icon={Sparkles}
          title="No metrics to forecast yet"
          description="Add campaign metrics by connecting a sandbox integration, importing a CSV, or creating an active campaign in demo mode."
          action={<Link to="/app/integrations"><Button><Plus className="h-4 w-4" /> Add data in Integrations</Button></Link>}
        />
      )}

      {data && hasData && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <ForecastKpi
              label={`Projected revenue · next ${horizon}d`}
              value={money(data.projected.revenue)}
              hint={`80% range ${money(data.projected.revenueLow)} – ${money(data.projected.revenueHigh)}`}
              delta={data.delta.revenue}
            />
            <ForecastKpi label={`Projected spend · next ${horizon}d`} value={money(data.projected.spend)} hint={`Last ${lookback}d: ${money(data.actual.spend)}`} delta={data.delta.spend} tone="amber" />
            <ForecastKpi label={`Projected leads · next ${horizon}d`} value={num(Math.round(data.projected.leads))} hint={`${Number(data.projected.roas || 0).toFixed(2)}× ROAS · ROI ${pct(data.projected.roi)}`} delta={data.delta.leads} tone="mint" />
            <ForecastKpi label="Projected profit" value={money(data.projected.profit)} hint={`Avg CPL ${money(data.projected.cpl, 2)} · CPA ${money(data.projected.cpa, 2)}`} />
          </div>

          <Card className="mt-4 p-5">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold">Revenue trajectory</h2>
                <p className="muted text-[11.5px]">
                  {data.period.historyStart} → {data.period.historyEnd} actual, then forecast to {data.period.forecastEnd}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-500 dark:text-[#a49dc0]">
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-iris-500" /> Actual</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded border-t-2 border-dashed border-mint-500" /> Forecast</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-mint-500/20" /> 80% confidence band</span>
              </div>
            </div>
            <ForecastChart data={chartRows} height={318} />
            <div className="mt-4 grid gap-3 border-t border-ink-900/[0.06] pt-4 dark:border-white/[0.07] sm:grid-cols-3">
              {[
                ['revenue', 'Revenue trend'],
                ['spend', 'Spend trend'],
                ['leads', 'Lead trend'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2 rounded-xl border border-ink-900/[0.06] px-3.5 py-2.5 dark:border-white/[0.07]">
                  <span className="text-[12px] font-medium">{label}</span>
                  <TrendPill trend={data.trends[key]} />
                </div>
              ))}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-500 dark:text-[#8f87aa]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {data.caveat}
            </p>
          </Card>

          {/* Budget-shift simulator */}
          <Card className="mt-4 overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-900/[0.06] p-5 dark:border-white/[0.07]">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-iris-500 to-[#c04bff] text-white shadow-[0_10px_18px_-10px_rgba(90,53,230,.85)]">
                  <Wand2 className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-[15px] font-semibold">Budget-shift simulator</h2>
                  <p className="muted mt-0.5 text-[11.5px]">
                    Move campaign budget between channels and see the modelled impact. Nothing is saved until you apply. Baseline uses the trailing {lookback} days.
                  </p>
                </div>
              </div>
              {simLoading && (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-500 dark:text-[#a49dc0]">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Recalculating…
                </span>
              )}
            </div>

            <div className="grid gap-5 p-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
              <div>
                <div className="space-y-3">
                  {shifts.length === 0 && (
                    <div className="rounded-xl border border-dashed border-ink-900/15 px-4 py-5 text-center dark:border-white/15">
                      <p className="text-[12.5px] font-medium">No shifts queued</p>
                      <p className="muted mt-1 text-[11.5px]">Add a shift to model moving budget from one channel to another.</p>
                    </div>
                  )}
                  {shifts.map((row, index) => (
                    <div key={index} className="rounded-xl border border-ink-900/[0.07] bg-canvas/60 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">Shift {index + 1}</p>
                        <button className="text-ink-500 transition hover:text-rose-500" onClick={() => removeShift(index)} aria-label={`Remove shift ${index + 1}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                        <Field label="Take from">
                          <Select value={row.from} onChange={(e) => updateShift(index, { from: e.target.value })} aria-label={`Shift ${index + 1} source channel`} className="py-2 text-[12.5px]">
                            {CHANNELS.map((c) => (
                              <option key={c} value={c}>{channelLabel(c)}</option>
                            ))}
                          </Select>
                        </Field>
                        <ArrowRight className="mb-2.5 h-4 w-4 text-ink-400" />
                        <Field label="Give to">
                          <Select value={row.to} onChange={(e) => updateShift(index, { to: e.target.value })} aria-label={`Shift ${index + 1} destination channel`} className="py-2 text-[12.5px]">
                            {CHANNELS.map((c) => (
                              <option key={c} value={c}>{channelLabel(c)}</option>
                            ))}
                          </Select>
                        </Field>
                      </div>
                      <Field label="Amount (USD)" className="mt-2.5" hint={channelBudgets[row.from] ? `${channelLabel(row.from)} has ${money(channelBudgets[row.from].budget)} in campaign budgets.` : undefined}>
                        <Input
                          type="number"
                          min="1"
                          step="50"
                          inputMode="decimal"
                          value={row.amount}
                          onChange={(e) => updateShift(index, { amount: e.target.value })}
                          aria-label={`Shift ${index + 1} amount`}
                          className="py-2 text-[12.5px]"
                        />
                      </Field>
                      {row.from === row.to && <p className="mt-1.5 text-[11.5px] font-medium text-amber-600 dark:text-amber-400">Pick two different channels for this shift.</p>}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={addShift} disabled={shifts.length >= 3}>
                    <Plus className="h-4 w-4" /> Add shift
                  </Button>
                  {shifts.length > 0 && (
                    <Button variant="ghost" onClick={() => { setShifts([]); setSim(null); setSimError(''); setSeeded(true); }}>
                      Clear
                    </Button>
                  )}
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-500 dark:text-[#8f87aa]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Modelled with a spend elasticity of {sim?.elasticity ?? 0.85}: a 10% budget increase returns about {(10 * (sim?.elasticity ?? 0.85)).toFixed(1)}% more revenue.
                </p>
              </div>

              <div className="min-w-0">
                {simError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-50 p-3 text-[12.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {simError}
                  </div>
                )}

                {!simError && !sim && (
                  <div className="grid h-full min-h-[220px] place-items-center rounded-xl border border-dashed border-ink-900/12 p-6 text-center dark:border-white/12">
                    <div>
                      <Sparkles className="mx-auto h-5 w-5 text-iris-400" />
                      <p className="mt-2 text-[13px] font-semibold">Your what-if results appear here</p>
                      <p className="muted mx-auto mt-1 max-w-sm text-[12px]">
                        Choose a source channel, a destination channel and an amount to compare the projected 30-day impact against the current plan.
                      </p>
                    </div>
                  </div>
                )}

                {sim && (
                  <div className={cx('transition-opacity', simLoading && 'opacity-60')}>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        { key: 'revenue', label: 'Revenue', fmt: (v) => money(v), delta: sim.delta.revenue, deltaFmt: 'money' },
                        { key: 'spend', label: 'Spend', fmt: (v) => money(v), delta: sim.delta.spend, deltaFmt: 'money' },
                        { key: 'leads', label: 'Leads', fmt: (v) => num(Math.round(v)), delta: sim.delta.leads, deltaFmt: 'num' },
                        { key: 'profit', label: 'Profit', fmt: (v) => money(v), delta: sim.delta.profit, deltaFmt: 'money' },
                        { key: 'roas', label: 'ROAS', fmt: (v) => `${Number(v || 0).toFixed(2)}×`, delta: sim.delta.roas, deltaFmt: 'num2' },
                        { key: 'roi', label: 'ROI', fmt: (v) => pct(v), delta: sim.delta.roiPts, deltaFmt: 'pts' },
                      ].map((item) => (
                        <div key={item.key} className="rounded-xl border border-ink-900/[0.06] px-3.5 py-3 dark:border-white/[0.08]">
                          <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-500 dark:text-[#9d95b8]">{item.label}</p>
                          <p className="mt-0.5 font-display text-[19px] font-semibold leading-tight">{item.fmt(sim.projected[item.key])}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {item.deltaFmt === 'money' && (
                              <DeltaChip value={sim.delta[item.key]} moneyValue goodDown={item.key === 'spend'} />
                            )}
                            {item.deltaFmt === 'num' && <DeltaChip value={sim.delta.leads} digits={1} />}
                            {item.deltaFmt === 'num2' && <DeltaChip value={sim.delta.roas} digits={2} suffix="×" />}
                            {item.deltaFmt === 'pts' && <DeltaChip value={sim.delta.roiPts} digits={1} suffix=" pts" />}
                            <span className="text-[11px] text-ink-500 dark:text-[#8f87aa]">from {item.fmt(sim.baseline[item.key])}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 overflow-x-auto rounded-xl border border-ink-900/[0.06] dark:border-white/[0.08]">
                      <table className="w-full min-w-[620px] text-left text-[12.5px]">
                        <thead className="bg-canvas/70 text-[10.5px] uppercase tracking-wide text-ink-500 dark:bg-white/[0.03] dark:text-[#9d95b8]">
                          <tr>
                            <th className="px-3.5 py-2.5 font-semibold">Channel</th>
                            <th className="px-3 py-2.5 text-right font-semibold">Budget before → after</th>
                            <th className="px-3 py-2.5 text-right font-semibold">Revenue before → after</th>
                            <th className="px-3 py-2.5 text-right font-semibold">Revenue Δ</th>
                            <th className="px-3 py-2.5 text-right font-semibold">ROI after</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sim.channels.map((c) => {
                            const changed = Math.abs(c.budgetDelta) > 0.005;
                            return (
                              <tr key={c.channel} className={cx('border-t border-ink-900/[0.05] dark:border-white/[0.06]', changed && 'bg-iris-50/50 dark:bg-iris-500/[0.07]')}>
                                <td className="px-3.5 py-2.5">
                                  <span className="inline-flex items-center gap-2 font-medium">
                                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                                    {c.fullLabel}
                                    {c.assumed && <Badge tone="amber">assumed</Badge>}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums">
                                  {money(c.baselineBudget)} <span className="text-ink-400">→</span> <span className={cx('font-semibold', changed && 'text-iris-700 dark:text-iris-300')}>{money(c.projectedBudget)}</span>
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums">
                                  {money(c.baselineRevenue)} <span className="text-ink-400">→</span> <span className="font-semibold">{money(c.projectedRevenue)}</span>
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <DeltaChip value={c.revenueDelta} moneyValue />
                                </td>
                                <td className="px-3 py-2.5 text-right tabular-nums">{c.projectedSpend > 0 ? pct(c.projectedRoi) : '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {sim.issues.length > 0 && (
                      <ul className="mt-3 space-y-2">
                        {sim.issues.map((issue, i) => (
                          <li
                            key={i}
                            className={cx(
                              'flex items-start gap-2 rounded-xl border px-3 py-2 text-[12px] leading-relaxed',
                              issue.tone === 'error'
                                ? 'border-rose-500/25 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                                : 'border-amber-500/25 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                            )}
                          >
                            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {issue.message}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas/70 px-4 py-3 dark:bg-white/[0.03]">
                      <div className="text-[12px]">
                        <p className="font-semibold">
                          {sim.applied.length
                            ? `${sim.applied.map((s) => `${money(s.amount)}: ${channelLabel(s.from)} → ${channelLabel(s.to)}`).join(' · ')}`
                            : 'No effective shift yet'}
                        </p>
                        <p className="muted mt-0.5 text-[11.5px]">
                          Projected {lookback}-day revenue {sim.delta.revenue >= 0 ? 'gain' : 'loss'}: <span className={cx('font-semibold', sim.delta.revenue >= 0 ? 'text-mint-600 dark:text-mint-400' : 'text-rose-500')}>{sim.delta.revenue >= 0 ? '+' : '−'}{money(Math.abs(sim.delta.revenue))}</span> ({sim.delta.revenuePct >= 0 ? '+' : ''}{sim.delta.revenuePct}%)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="ghost" onClick={() => setShowNotes((v) => !v)}>{showNotes ? 'Hide assumptions' : 'Assumptions'}</Button>
                        {canApply ? (
                          <Button onClick={() => setConfirmOpen(true)} disabled={!sim.applied.length || simLoading}>
                            <Wand2 className="h-4 w-4" /> Apply to budgets
                          </Button>
                        ) : (
                          <span className="text-[11.5px] text-ink-500 dark:text-[#a49dc0]">Only managers and admins can apply budget changes.</span>
                        )}
                      </div>
                    </div>

                    {showNotes && (
                      <ul className="mt-3 list-disc space-y-1 pl-5 text-[11.5px] leading-relaxed text-ink-500 dark:text-[#a49dc0]">
                        {sim.notes.map((note, i) => (
                          <li key={i}>{note}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Modal
            open={confirmOpen}
            onClose={() => (!applying ? setConfirmOpen(false) : null)}
            title="Apply budget shifts?"
            description="This updates your live campaign budgets and linked budget records right away."
            footer={
              <>
                <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={applying}>Cancel</Button>
                <Button onClick={applyShift} loading={applying}>Apply shifts</Button>
              </>
            }
          >
            {sim && (
              <div className="space-y-3">
                <ul className="space-y-2">
                  {sim.applied.map((s, i) => (
                    <li key={i} className="flex items-center justify-between rounded-xl border border-ink-900/[0.07] px-3.5 py-2.5 text-[13px] dark:border-white/[0.08]">
                      <span>{channelLabel(s.from)} <ArrowRight className="mx-1 inline h-3.5 w-3.5" /> {channelLabel(s.to)}</span>
                      <span className="font-semibold">{money(s.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl bg-canvas/70 px-3.5 py-3 text-[12px] dark:bg-white/[0.03]">
                  <p>
                    Modelled {lookback}-day impact: revenue <span className="font-semibold">{sim.delta.revenue >= 0 ? '+' : '−'}{money(Math.abs(sim.delta.revenue))}</span>, profit{' '}
                    <span className="font-semibold">{sim.delta.profit >= 0 ? '+' : '−'}{money(Math.abs(sim.delta.profit))}</span>, ROAS <span className="font-semibold">{sim.projected.roas.toFixed(2)}×</span>.
                  </p>
                </div>
                <p className="text-[11.5px] leading-relaxed text-ink-500 dark:text-[#a49dc0]">
                  Each affected channel's new total is split across its campaigns in proportion to their current budgets. Budget alert thresholds may reset, and the change is recorded in the activity log.
                </p>
                {sim.issues.length > 0 && (
                  <p className="text-[11.5px] font-medium text-amber-700 dark:text-amber-400">{sim.issues.length} warning{sim.issues.length === 1 ? '' : 's'} noted in the simulation will be carried into the result.</p>
                )}
              </div>
            )}
          </Modal>
        </>
      )}
    </div>
  );
}
