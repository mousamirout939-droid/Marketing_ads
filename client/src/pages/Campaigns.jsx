import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown, BarChart3, Megaphone, MoreHorizontal, Pause, Pencil, Play, Plus, Search, Trash2,
} from 'lucide-react';
import {
  dateInput, dateLong, errorFields, errorMessage, http, money, num, pct, useAuth, useFetch,
} from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, cx, useToast } from '../components/ui.jsx';
import { formatMetric } from '../components/bits.jsx';

const CHANNELS = [['google', 'Google'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['email', 'Email']];
const STATUSES = [['draft', 'Draft'], ['active', 'Active'], ['paused', 'Paused'], ['completed', 'Completed']];
const EMPTY = {
  name: '', channel: 'google', status: 'draft', objective: 'leads', description: '',
  startDate: dateInput(new Date()), endDate: dateInput(new Date(Date.now() + 30 * 86400000)),
  totalBudget: 5000, dailyBudget: 150, audience: '', assignedTo: '', tags: '',
};

export default function Campaigns() {
  const { user } = useAuth();
  const toast = useToast();
  const canWrite = ['owner', 'admin', 'manager'].includes(user?.role);
  const canDelete = ['owner', 'admin'].includes(user?.role);
  const [filters, setFilters] = useState({ search: '', status: 'all', channel: 'all', sort: 'newest', page: 1 });
  const [debounced, setDebounced] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(filters.search), 350);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const query = new URLSearchParams({ ...filters, search: debounced, limit: 8 }).toString();
  const { data, loading, error, refresh } = useFetch(`/campaigns?${query}`, { deps: [query] });
  const audiences = useFetch('/audiences?limit=100');
  const team = useFetch('/team');

  const summary = data?.summary || { all: 0, active: 0 };

  const setStatus = async (campaign, status) => {
    setBusyId(campaign._id);
    try {
      await http.patch(`/campaigns/${campaign._id}/status`, { status });
      toast(`Campaign ${status}.`);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusyId(null);
      setMenuFor(null);
    }
  };

  const remove = async () => {
    try {
      await http.delete(`/campaigns/${confirmDelete._id}`);
      toast('Campaign and its metrics were deleted.');
      setConfirmDelete(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Campaigns"
        subtitle="Create, filter and pause campaigns. Spend and ROI recalculate from daily metric records."
        actions={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> New campaign</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
          <Input placeholder="Search campaigns or tags" className="pl-9" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))} />
        </div>
        <Select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} className="w-auto">
          <option value="all">All statuses ({summary.all})</option>
          {STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select value={filters.channel} onChange={(e) => setFilters((f) => ({ ...f, channel: e.target.value, page: 1 }))} className="w-auto">
          <option value="all">All channels</option>
          {CHANNELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))} className="w-auto">
          <option value="newest">Newest first</option>
          <option value="name">Name A–Z</option>
          <option value="budget">Largest budget</option>
          <option value="ending">Ending soonest</option>
        </Select>
        {(filters.search || filters.status !== 'all' || filters.channel !== 'all') && (
          <Button variant="subtle" onClick={() => setFilters({ search: '', status: 'all', channel: 'all', sort: 'newest', page: 1 })}>Clear</Button>
        )}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
          <Card className="overflow-visible">
            {loading && !data ? (
              <div className="space-y-3 p-4">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : !data?.items.length ? (
              <EmptyState icon={Megaphone} title="No campaigns match those filters" description="Try clearing filters or create a new campaign to get started." action={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> New campaign</Button>} />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr><th>Campaign</th><th>Status</th><th>Budget</th><th>Spend</th><th>ROI</th><th>Dates</th><th /></tr>
                    </thead>
                    <tbody>
                      {data.items.map((campaign) => {
                        const used = campaign.totalBudget ? Math.round((campaign.performance.spend / campaign.totalBudget) * 100) : 0;
                        return (
                          <tr key={campaign._id}>
                            <td>
                              <p className="max-w-[240px] truncate font-semibold">{campaign.name}</p>
                              <p className="muted text-[11px] capitalize">{campaign.channel} · {campaign.objective} · {campaign.performance.clicks.toLocaleString()} clicks</p>
                            </td>
                            <td><Badge tone={campaign.status === 'active' ? 'mint' : campaign.status === 'paused' ? 'amber' : campaign.status === 'completed' ? 'iris' : 'slate'} dot>{campaign.status}</Badge></td>
                            <td>
                              <p>{money(campaign.totalBudget)}</p>
                              <div className="mt-1 flex items-center gap-1.5"><Progress value={used} tone={used > 95 ? 'rose' : 'iris'} className="w-16" /><span className="muted text-[10.5px]">{used}%</span></div>
                            </td>
                            <td>{money(campaign.performance.spend)}<p className="muted text-[10.5px]">CPA {money(campaign.performance.cpa, 2)}</p></td>
                            <td className={cx('font-semibold', campaign.performance.roi >= 0 ? 'text-mint-600' : 'text-rose-500')}>{pct(campaign.performance.roi)}</td>
                            <td className="whitespace-nowrap text-[11.5px]">{dateLong(campaign.startDate)}<p className="muted">to {dateLong(campaign.endDate)}</p></td>
                            <td className="relative text-right">
                              <button className="btn-subtle h-8 w-8 rounded-lg p-0" onClick={() => setMenuFor(menuFor === campaign._id ? null : campaign._id)} aria-label="Campaign actions">
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                              {menuFor === campaign._id && (
                                <>
                                  <div className="fixed inset-0 z-10" onClick={() => setMenuFor(null)} />
                                  <div className="absolute right-3 z-20 w-40 rounded-xl border border-ink-900/[0.08] bg-white p-1 text-left shadow-lift dark:border-white/10 dark:bg-[#1d1733]">
                                    {canWrite && <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] hover:bg-iris-50 dark:hover:bg-white/[0.06]" onClick={() => { setEditing(campaign); setMenuFor(null); }}><Pencil className="h-3.5 w-3.5" /> Edit</button>}
                                    {canWrite && campaign.status !== 'active' && <button disabled={busyId === campaign._id} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] hover:bg-iris-50 dark:hover:bg-white/[0.06]" onClick={() => setStatus(campaign, 'active')}><Play className="h-3.5 w-3.5" /> Activate</button>}
                                    {canWrite && campaign.status === 'active' && <button disabled={busyId === campaign._id} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] hover:bg-iris-50 dark:hover:bg-white/[0.06]" onClick={() => setStatus(campaign, 'paused')}><Pause className="h-3.5 w-3.5" /> Pause</button>}
                                    {canDelete && <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => { setConfirmDelete(campaign); setMenuFor(null); }}><Trash2 className="h-3.5 w-3.5" /> Delete</button>}
                                  </div>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pager pagination={data.pagination} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
              </>
            )}
          </Card>

          <div className="space-y-3">
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Pipeline snapshot</p>
              <div className="mt-3 space-y-2.5">
                {STATUSES.map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between text-[12.5px]">
                    <span className="inline-flex items-center gap-2"><span className={cx('h-1.5 w-1.5 rounded-full', key === 'active' ? 'bg-mint-500' : key === 'paused' ? 'bg-amber-400' : key === 'completed' ? 'bg-iris-500' : 'bg-ink-500/40')} />{label}</span>
                    <span className="font-semibold">{data?.summary?.[key] ?? 0}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-xl bg-iris-50 p-3 text-[11.5px] leading-relaxed text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">
                <BarChart3 className="mb-1 h-3.5 w-3.5" />
                Metrics shown are workspace records. Google Ads and Meta Ads are not connected in this demo.
              </div>
            </Card>
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Top performers</p>
              {[...(data?.items || [])].sort((a, b) => b.performance.roi - a.performance.roi).slice(0, 3).map((c) => (
                <div key={c._id} className="mt-3">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="shrink-0 font-semibold text-mint-600">{pct(c.performance.roi)}</span>
                  </div>
                  <Progress className="mt-1" value={Math.min(100, Math.max(2, c.performance.roi / 4))} tone="mint" />
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      <CampaignForm
        open={Boolean(editing)}
        initial={editing}
        audiences={audiences.data?.items || []}
        members={team.data?.members || []}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); refresh(); }}
      />

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete this campaign?"
        description="This also removes its daily metrics and budget allocation. Leads stay in the pipeline but lose the campaign link."
        footer={<><Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button><Button className="bg-rose-500 text-white hover:bg-rose-600" onClick={remove}>Delete campaign</Button></>}
      >
        <p className="text-sm"><strong>{confirmDelete?.name}</strong> will be permanently removed.</p>
      </Modal>
    </div>
  );
}

function Pager({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-[12px]">
      <span className="muted">Page {pagination.page} of {pagination.pages} · {pagination.total} records</span>
      <div className="flex gap-2">
        <Button variant="ghost" className="px-3 py-1.5" disabled={!pagination.hasPrev} onClick={() => onPage(pagination.page - 1)}>Previous</Button>
        <Button variant="ghost" className="px-3 py-1.5" disabled={!pagination.hasNext} onClick={() => onPage(pagination.page + 1)}>Next</Button>
      </div>
    </div>
  );
}

function CampaignForm({ open, initial, audiences, members, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && initial) {
      setForm({
        ...EMPTY,
        ...initial,
        startDate: dateInput(initial.startDate),
        endDate: dateInput(initial.endDate),
        audience: initial.audience?._id || initial.audience || '',
        assignedTo: initial.assignedTo?._id || initial.assignedTo || '',
        tags: Array.isArray(initial.tags) ? initial.tags.join(', ') : initial.tags || '',
      });
      setErrors({});
    }
  }, [open, initial]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    const payload = {
      ...form,
      totalBudget: Number(form.totalBudget) || 0,
      dailyBudget: Number(form.dailyBudget) || 0,
      audience: form.audience || undefined,
      assignedTo: form.assignedTo || undefined,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
    };
    try {
      if (initial?._id) await http.put(`/campaigns/${initial._id}`, payload);
      else await http.post('/campaigns', payload);
      toast(initial?._id ? 'Campaign updated.' : 'Campaign created with a budget allocation.');
      onSaved();
    } catch (error) {
      setErrors(errorFields(error));
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial?._id ? 'Edit campaign' : 'New campaign'}
      description="Budgets are allocated automatically and tracked against daily metrics."
      width="max-w-2xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>{initial?._id ? 'Save changes' : 'Create campaign'}</Button></>}
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name" error={errors.name} className="sm:col-span-2">
          <Input value={form.name} onChange={set('name')} placeholder="Search — High-intent demo requests" required />
        </Field>
        <Field label="Channel" error={errors.channel}>
          <Select value={form.channel} onChange={set('channel')}>{CHANNELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </Field>
        <Field label="Objective" error={errors.objective}>
          <Select value={form.objective} onChange={set('objective')}>{['awareness', 'traffic', 'leads', 'sales', 'engagement', 'retention'].map((o) => <option key={o} value={o}>{o}</option>)}</Select>
        </Field>
        <Field label="Status" error={errors.status}>
          <Select value={form.status} onChange={set('status')}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </Field>
        <Field label="Daily budget (USD)" error={errors.dailyBudget}>
          <Input type="number" min="0" step="1" value={form.dailyBudget} onChange={set('dailyBudget')} />
        </Field>
        <Field label="Start date" error={errors.startDate}><Input type="date" value={form.startDate} onChange={set('startDate')} required /></Field>
        <Field label="End date" error={errors.endDate}><Input type="date" value={form.endDate} onChange={set('endDate')} required /></Field>
        <Field label="Total budget (USD)" error={errors.totalBudget}><Input type="number" min="0" step="50" value={form.totalBudget} onChange={set('totalBudget')} /></Field>
        <Field label="Landing URL" error={errors.landingUrl}><Input type="url" value={form.landingUrl || ''} onChange={set('landingUrl')} placeholder="https://example.com/offer" /></Field>
        <Field label="Audience" error={errors.audience}>
          <Select value={form.audience} onChange={set('audience')}><option value="">No audience selected</option>{audiences.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}</Select>
        </Field>
        <Field label="Owner" error={errors.assignedTo}>
          <Select value={form.assignedTo} onChange={set('assignedTo')}><option value="">Unassigned</option>{members.map((m) => <option key={m._id} value={m.user?._id || m.user}>{m.name}</option>)}</Select>
        </Field>
        <Field label="Tags" hint="Comma separated, up to 10" error={errors.tags} className="sm:col-span-2">
          <Input value={form.tags} onChange={set('tags')} placeholder="retargeting, bottom-funnel" />
        </Field>
        <Field label="Notes" error={errors.notes} className="sm:col-span-2">
          <textarea rows={3} value={form.notes} onChange={set('notes')} className="input resize-y" placeholder="Channel plan, creative direction, constraints…" />
        </Field>
      </form>
    </Modal>
  );
}
