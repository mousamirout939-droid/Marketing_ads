import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Phone, Plus, Search, Trash2, UserCheck, Users } from 'lucide-react';
import { errorMessage, http, money, num, timeAgo, useAuth, useFetch, dateShort } from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

const STATUSES = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
const SOURCES = ['google', 'facebook', 'instagram', 'linkedin', 'youtube', 'email', 'referral', 'organic'];
const EMPTY = { name: '', email: '', phone: '', company: '', jobTitle: '', status: 'new', source: 'google', campaign: '', assignedTo: '', value: 0, notes: '' };

export default function Leads() {
  const { user } = useAuth();
  const toast = useToast();
  const canWrite = ['owner', 'admin', 'manager'].includes(user?.role);
  const canDelete = ['owner', 'admin'].includes(user?.role);
  const [filters, setFilters] = useState({ search: '', status: 'all', source: 'all', page: 1 });
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => ({ ...f, search, page: 1 })), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const query = new URLSearchParams({ ...filters, limit: 10 }).toString();
  const { data, loading, error, refresh } = useFetch(`/leads?${query}`, { deps: [query] });
  const campaigns = useFetch('/campaigns?limit=100');
  const team = useFetch('/team');

  const patch = async (lead, payload) => {
    try {
      await http.patch(`/leads/${lead._id}/status`, payload);
      toast('Lead stage updated.');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const convert = async (lead) => {
    try {
      await http.post(`/leads/${lead._id}/convert`, { value: lead.value || 1000 });
      toast(`${lead.name} marked as won.`);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    try {
      await http.delete(`/leads/${confirm._id}`);
      toast('Lead deleted.');
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const summary = data?.summary;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Lead management"
        subtitle="Move contacts through the pipeline, assign owners and convert deals."
        actions={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> Add lead</Button>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[['Total leads', summary?.total ?? 0], ['Pipeline value', money(summary?.pipelineValue ?? 0)], ['Won value', money(summary?.wonValue ?? 0)], ['Needs follow-up', summary?.byStatus?.new ?? 0]].map(([label, value]) => (
          <Card key={label} className="p-4"><p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500 dark:text-[#9d95b8]">{label}</p><p className="mt-1 font-display text-[22px] font-semibold">{value}</p></Card>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
          <Input placeholder="Search name, email or company" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} className="w-auto">
          <option value="all">All stages</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={filters.source} onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value, page: 1 }))} className="w-auto">
          <option value="all">All sources</option>{SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>

      {error ? <ErrorState message={error} onRetry={refresh} /> : (
        <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
          <Card>
            {loading && !data ? <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> :
              !data?.items.length ? <EmptyState icon={Users} title="No leads match" description="Adjust the filters or add your first lead." action={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> Add lead</Button>} /> : (
                <>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Contact</th><th>Stage</th><th>Source</th><th>Value</th><th>Owner</th><th>Created</th><th /></tr></thead>
                      <tbody>
                        {data.items.map((lead) => (
                          <tr key={lead._id}>
                            <td>
                              <button className="text-left" onClick={() => canWrite && setEditing(lead)}>
                                <p className="font-semibold">{lead.name}</p>
                                <p className="muted text-[11px]">{lead.company || '—'}{lead.email ? ` · ${lead.email}` : ''}</p>
                              </button>
                            </td>
                            <td>
                              <select value={lead.status} disabled={!canWrite} onChange={(e) => patch(lead, { status: e.target.value })} className="rounded-lg border border-ink-900/10 bg-white px-2 py-1 text-[11.5px] font-semibold capitalize dark:border-white/10 dark:bg-white/[0.05]">
                                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </td>
                            <td className="capitalize">{lead.source}<p className="muted text-[10.5px]">{lead.campaign?.name || 'No campaign'}</p></td>
                            <td>{money(lead.value)}</td>
                            <td className="text-[12px]">{lead.assignedTo?.name || <span className="muted">Unassigned</span>}</td>
                            <td className="whitespace-nowrap text-[11.5px]">{dateShort(lead.createdAt)}<p className="muted text-[10.5px]">{timeAgo(lead.createdAt)}</p></td>
                            <td>
                              <div className="flex justify-end gap-1">
                                {canWrite && lead.status !== 'won' && <button className="btn-subtle h-8 w-8 rounded-lg p-0" title="Mark won" onClick={() => convert(lead)}><CheckCircle2 className="h-4 w-4" /></button>}
                                {canDelete && <button className="btn-subtle h-8 w-8 rounded-lg p-0 text-rose-500" title="Delete lead" onClick={() => setConfirm(lead)}><Trash2 className="h-4 w-4" /></button>}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {data.pagination.pages > 1 && (
                    <div className="flex items-center justify-between px-4 py-3 text-[12px]"><span className="muted">Page {data.pagination.page} of {data.pagination.pages}</span>
                      <div className="flex gap-2"><Button variant="ghost" className="px-3 py-1.5" disabled={!data.pagination.hasPrev} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>Previous</Button><Button variant="ghost" className="px-3 py-1.5" disabled={!data.pagination.hasNext} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}>Next</Button></div>
                    </div>
                  )}
                </>
              )}
          </Card>

          <Card className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Pipeline by stage</p>
            <div className="mt-3 space-y-2.5">
              {STATUSES.map((status) => {
                const count = summary?.byStatus?.[status] || 0;
                const max = Math.max(...Object.values(summary?.byStatus || { x: 1 }));
                return (
                  <button key={status} className="w-full text-left" onClick={() => setFilters((f) => ({ ...f, status, page: 1 }))}>
                    <div className="flex items-center justify-between text-[12px]"><span className="capitalize">{status}</span><span className="font-semibold">{count}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-900/[0.06] dark:bg-white/10"><div className={cx('h-full rounded-full', status === 'won' ? 'bg-mint-500' : status === 'lost' ? 'bg-rose-400' : 'bg-iris-500')} style={{ width: `${Math.max(3, (count / max) * 100)}%` }} /></div>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 rounded-xl bg-iris-50 p-3 text-[11.5px] leading-relaxed text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">
              <UserCheck className="mb-1 h-3.5 w-3.5" /> Assign a lead to trigger a follow-up task. Converted leads appear as won value.
            </div>
          </Card>
        </div>
      )}

      <LeadForm open={Boolean(editing)} initial={editing} campaigns={campaigns.data?.items || []} members={team.data?.members || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />

      <Modal open={Boolean(confirm)} onClose={() => setConfirm(null)} title="Delete this lead?" description="This permanently removes the contact and its notes." footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button className="bg-rose-500 text-white hover:bg-rose-600" onClick={remove}>Delete</Button></>}>
        <p className="text-sm">{confirm?.name} will be removed from the pipeline.</p>
      </Modal>
    </div>
  );
}

function LeadForm({ open, initial, campaigns, members, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open && initial) {
      setForm({ ...EMPTY, ...initial, campaign: initial.campaign?._id || initial.campaign || '', assignedTo: initial.assignedTo?._id || initial.assignedTo || '' });
      setErrors({});
    }
  }, [open, initial]);

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form, value: Number(form.value) || 0, campaign: form.campaign || undefined, assignedTo: form.assignedTo || undefined };
      if (initial?._id) await http.put(`/leads/${initial._id}`, payload);
      else await http.post('/leads', payload);
      toast(initial?._id ? 'Lead updated.' : 'Lead added to the pipeline.');
      onSaved();
    } catch (error) {
      setErrors(Object.fromEntries((error.response?.data?.details || []).map((d) => [d.field, d.message])));
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial?._id ? 'Edit lead' : 'Add lead'} description="Capture contact details, assign an owner and set the deal value." width="max-w-2xl"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>{initial?._id ? 'Save lead' : 'Add lead'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name}><Input value={form.name} onChange={set('name')} required /></Field>
        <Field label="Company" error={errors.company}><Input value={form.company} onChange={set('company')} /></Field>
        <Field label="Email" error={errors.email}><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/40" /><Input type="email" className="pl-9" value={form.email} onChange={set('email')} /></div></Field>
        <Field label="Phone" error={errors.phone}><div className="relative"><Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/40" /><Input className="pl-9" value={form.phone} onChange={set('phone')} /></div></Field>
        <Field label="Stage"><Select value={form.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></Field>
        <Field label="Source"><Select value={form.source} onChange={set('source')}>{SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></Field>
        <Field label="Campaign"><Select value={form.campaign} onChange={set('campaign')}><option value="">No campaign</option>{campaigns.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select></Field>
        <Field label="Assigned to"><Select value={form.assignedTo} onChange={set('assignedTo')}><option value="">Unassigned</option>{members.map((m) => <option key={m._id} value={m.user?._id || m.user}>{m.name}</option>)}</Select></Field>
        <Field label="Deal value (USD)" error={errors.value}><Input type="number" min="0" value={form.value} onChange={set('value')} /></Field>
        <Field label="Job title"><Input value={form.jobTitle} onChange={set('jobTitle')} /></Field>
        <Field label="Notes" className="sm:col-span-2"><textarea rows={3} className="input" value={form.notes} onChange={set('notes')} placeholder="Discovery call notes, next steps…" /></Field>
      </form>
    </Modal>
  );
}
