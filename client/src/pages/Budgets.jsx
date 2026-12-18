import { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Check, Landmark, Plus, Trash2, Wallet } from 'lucide-react';
import { errorMessage, http, money, pct, useAuth, useFetch, dateLong, dateInput } from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

export default function Budgets() {
  const { user } = useAuth();
  const toast = useToast();
  const canWrite = ['owner', 'admin', 'manager'].includes(user?.role);
  const canDelete = ['owner', 'admin'].includes(user?.role);
  const { data, loading, error, refresh } = useFetch('/budgets');
  const campaigns = useFetch('/campaigns?limit=100');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  const checkAlerts = async () => {
    setBusy(true);
    try {
      const { data: result } = await http.post('/budgets/check-alerts');
      toast(result.message, result.created ? 'success' : 'info');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (budget) => {
    try {
      await http.delete(`/budgets/${budget._id}`);
      toast('Budget deleted.');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const summary = data?.summary;
  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Budget management"
        subtitle="Allocations, live spend and pacing projections. Alerts are created automatically when a threshold is crossed."
        actions={<><Button variant="ghost" onClick={checkAlerts} loading={busy}><BellRing className="h-4 w-4" /> Check alerts</Button>{canWrite && <Button onClick={() => setEditing({ campaign: '', amount: 5000, periodStart: dateInput(new Date()), periodEnd: dateInput(new Date(Date.now() + 30 * 86400000)), alertThreshold: 80, notes: '' })}><Plus className="h-4 w-4" /> New budget</Button>}</>}
      />

      {error ? <ErrorState message={error} onRetry={refresh} /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Allocated', money(summary?.allocated ?? 0), Landmark],
              ['Spent', money(summary?.spent ?? 0), Wallet],
              ['Remaining', money(summary?.remaining ?? 0), Check],
              ['Alerts', `${(summary?.warning ?? 0) + (summary?.exceeded ?? 0)}`, AlertTriangle],
            ].map(([label, value, Icon]) => (
              <Card key={label} className="p-4">
                <div className="flex items-start justify-between"><div><p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{label}</p><p className="mt-1.5 font-display text-[22px] font-semibold">{value}</p></div><span className="grid h-8 w-8 place-items-center rounded-lg bg-iris-500/10 text-iris-600"><Icon className="h-4 w-4" /></span></div>
              </Card>
            ))}
          </div>

          <Card className="mt-4 p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="font-display text-[15px] font-semibold">Portfolio utilization</h2><p className="muted text-[11.5px]">Spend is summed from daily metrics inside each budget period.</p></div>
              <Badge tone={summary?.utilization > 90 ? 'rose' : summary?.utilization > 70 ? 'amber' : 'mint'}>{pct(summary?.utilization ?? 0)} used</Badge>
            </div>
            <Progress className="mt-4 h-2.5" value={summary?.utilization ?? 0} tone={summary?.utilization > 90 ? 'rose' : 'iris'} />
            <div className="mt-2 flex justify-between text-[11px] text-ink-500"><span>{money(summary?.spent ?? 0)} spent</span><span>{money(summary?.allocated ?? 0)} allocated</span></div>
          </Card>

          {loading && !data ? <div className="mt-4 space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div> :
            !data?.items.length ? <Card className="mt-4"><EmptyState icon={Wallet} title="No budgets yet" description="Create a budget to track pacing and trigger alerts." action={canWrite && <Button onClick={() => setEditing({ campaign: '', amount: 5000, periodStart: dateInput(new Date()), periodEnd: dateInput(new Date(Date.now() + 30 * 86400000)), alertThreshold: 80 })}><Plus className="h-4 w-4" /> New budget</Button>} /></Card> :
              <div className="mt-4 space-y-3">
                {data.items.map((budget) => (
                  <Card key={budget._id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{budget.campaign?.name || 'Unlinked budget'}</p>
                          <Badge tone={budget.status === 'exceeded' ? 'rose' : budget.status === 'warning' ? 'amber' : 'mint'} dot>{budget.status}</Badge>
                          {budget.campaign?.channel && <Badge tone="slate">{budget.campaign.channel}</Badge>}
                        </div>
                        <p className="muted mt-1 text-[11.5px]">{budget.periodLabel} · threshold {budget.alertThreshold}% · {budget.daysRemaining} days left</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {canWrite && <Button variant="subtle" className="px-2.5 py-1.5 text-[12px]" onClick={() => setEditing({ ...budget, campaign: budget.campaign?._id, periodStart: dateInput(budget.periodStart), periodEnd: dateInput(budget.periodEnd) })}>Edit</Button>}
                        {canDelete && <button className="btn-subtle h-8 w-8 rounded-lg p-0 text-rose-500" onClick={() => remove(budget)} aria-label="Delete budget"><Trash2 className="h-4 w-4" /></button>}
                      </div>
                    </div>
                    <div className="mt-3 grid gap-4 sm:grid-cols-[1.4fr_1fr] sm:items-center">
                      <div>
                        <div className="flex justify-between text-[12px]"><span>{money(budget.spent)} spent</span><span className="font-semibold">{budget.utilization}%</span></div>
                        <Progress className="mt-1.5" value={budget.utilization} tone={budget.status === 'exceeded' ? 'rose' : budget.status === 'warning' ? 'amber' : 'iris'} />
                        <div className="mt-1 flex justify-between text-[10.5px] text-ink-500"><span>{money(budget.remaining)} remaining</span><span>{money(budget.amount)} total</span></div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-center">
                        <div className="rounded-lg bg-ink-900/[0.03] px-2 py-1.5 dark:bg-white/[0.04]"><p className="text-[10px] uppercase tracking-wide text-ink-500">Daily pace</p><p className="text-[12.5px] font-semibold">{money(budget.dailyPace)}</p></div>
                        <div className={cx('rounded-lg px-2 py-1.5', budget.projectedOverrun > 0 ? 'bg-rose-500/10' : 'bg-mint-500/10')}><p className="text-[10px] uppercase tracking-wide text-ink-500">Projected</p><p className={cx('text-[12.5px] font-semibold', budget.projectedOverrun > 0 && 'text-rose-500')}>{money(budget.projectedSpend)}</p></div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>}
        </>
      )}

      <BudgetForm open={Boolean(editing)} initial={editing} campaigns={campaigns.data?.items || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
    </div>
  );
}

function BudgetForm({ open, initial, campaigns, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && initial) setForm(initial); }, [open, initial]);
  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { campaign: form.campaign, amount: Number(form.amount) || 0, periodStart: form.periodStart, periodEnd: form.periodEnd, alertThreshold: Number(form.alertThreshold) || 80, notes: form.notes || '' };
      if (initial?._id) await http.put(`/budgets/${initial._id}`, payload);
      else await http.post('/budgets', payload);
      toast(initial?._id ? 'Budget updated.' : 'Budget created.');
      onSaved();
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial?._id ? 'Edit budget' : 'New budget'} description="A budget creates pacing projections and automatic threshold alerts." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>{initial?._id ? 'Save budget' : 'Create budget'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign" className="sm:col-span-2"><Select value={form.campaign || ''} onChange={set('campaign')} required><option value="">Select a campaign</option>{campaigns.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select></Field>
        <Field label="Amount (USD)"><Input type="number" min="1" value={form.amount || ''} onChange={set('amount')} required /></Field>
        <Field label="Alert threshold (%)"><Input type="number" min="1" max="100" value={form.alertThreshold || 80} onChange={set('alertThreshold')} /></Field>
        <Field label="Period start"><Input type="date" value={form.periodStart || ''} onChange={set('periodStart')} required /></Field>
        <Field label="Period end"><Input type="date" value={form.periodEnd || ''} onChange={set('periodEnd')} required /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={form.notes || ''} onChange={set('notes')} placeholder="Quarterly allocation approved by finance" /></Field>
      </form>
    </Modal>
  );
}
