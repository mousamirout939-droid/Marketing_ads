import { useEffect, useState } from 'react';
import { Pencil, Plus, Search, Target, Trash2, Users } from 'lucide-react';
import { errorMessage, http, num, useAuth, useFetch } from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

const EMPTY = {
  name: '', description: '', status: 'active', estimatedSize: 100000,
  demographics: { ageMin: 18, ageMax: 65, gender: 'all', locations: '', interests: '', devices: ['mobile', 'desktop'], income: 'any' },
};

export default function Audiences() {
  const { user } = useAuth();
  const toast = useToast();
  const canWrite = ['owner', 'admin', 'manager'].includes(user?.role);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, loading, error, refresh } = useFetch(`/audiences?limit=24&search=${encodeURIComponent(debounced)}`, { deps: [debounced] });

  const remove = async () => {
    try {
      await http.delete(`/audiences/${confirm._id}`);
      toast('Audience deleted and detached from campaigns.');
      setConfirm(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader title="Audiences" subtitle="Reusable targeting segments attached to campaigns. Sizes are estimates, not platform counts." actions={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> New audience</Button>} />

      <div className="mb-4 flex items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
          <Input placeholder="Search segments or interests" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <span className="muted text-[12px]">{data?.pagination?.total ?? 0} segments</span>
      </div>

      {error ? <ErrorState message={error} onRetry={refresh} /> : loading && !data ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44" />)}</div> :
        !data?.items.length ? <Card><EmptyState icon={Target} title="No audiences yet" description="Create a segment to reuse across campaigns." action={canWrite && <Button onClick={() => setEditing({ ...EMPTY })}><Plus className="h-4 w-4" /> New audience</Button>} /></Card> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((audience) => (
              <Card key={audience._id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{audience.name}</p>
                    <p className="muted mt-1 line-clamp-2 text-[12px] leading-relaxed">{audience.description || 'No description'}</p>
                  </div>
                  <Badge tone={audience.status === 'active' ? 'mint' : audience.status === 'archived' ? 'slate' : 'amber'}>{audience.status}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="chip bg-iris-500/10 text-iris-700 dark:text-iris-300"><Users className="h-3 w-3" /> {num(audience.estimatedSize)} est.</span>
                  <span className="chip bg-ink-900/[0.05] text-ink-600 dark:bg-white/[0.07] dark:text-[#b9b1d3]">{audience.demographics?.ageMin}–{audience.demographics?.ageMax} yrs</span>
                  {audience.demographics?.locations?.slice(0, 1).map((loc) => <span key={loc} className="chip bg-ink-900/[0.05] text-ink-600 dark:bg-white/[0.07] dark:text-[#b9b1d3]">{loc}</span>)}
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {(audience.demographics?.interests || []).slice(0, 3).map((interest) => <span key={interest} className="rounded-md bg-iris-50 px-1.5 py-0.5 text-[10.5px] text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">{interest}</span>)}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-ink-900/[0.05] pt-3 dark:border-white/[0.06]">
                  <span className="muted text-[11px]">{audience.campaignCount} campaign{audience.campaignCount === 1 ? '' : 's'}</span>
                  {canWrite && <div className="flex gap-1">
                    <button className="btn-subtle h-8 w-8 rounded-lg p-0" onClick={() => setEditing({ ...audience, demographics: { ...audience.demographics, locations: (audience.demographics?.locations || []).join(', '), interests: (audience.demographics?.interests || []).join(', ') } })} aria-label="Edit audience"><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="btn-subtle h-8 w-8 rounded-lg p-0 text-rose-500" onClick={() => setConfirm(audience)} aria-label="Delete audience"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>}
                </div>
              </Card>
            ))}
          </div>
        )}

      <AudienceForm open={Boolean(editing)} initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
      <Modal open={Boolean(confirm)} onClose={() => setConfirm(null)} title="Delete audience?" description="Campaigns using this segment will be detached, not deleted." footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button className="bg-rose-500 text-white hover:bg-rose-600" onClick={remove}>Delete</Button></>}>
        <p className="text-sm">{confirm?.name} will be removed.</p>
      </Modal>
    </div>
  );
}

function AudienceForm({ open, initial, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && initial) {
      setForm({
        ...EMPTY,
        ...initial,
        demographics: {
          ...EMPTY.demographics,
          ...(initial.demographics || {}),
          locations: Array.isArray(initial.demographics?.locations) ? initial.demographics.locations.join(', ') : initial.demographics?.locations || '',
          interests: Array.isArray(initial.demographics?.interests) ? initial.demographics.interests.join(', ') : initial.demographics?.interests || '',
        },
      });
    }
  }, [open, initial]);

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));
  const setDemo = (key) => (e) => setForm((p) => ({ ...p, demographics: { ...p.demographics, [key]: e.target.value } }));
  const toggleDevice = (device) => setForm((p) => ({
    ...p,
    demographics: { ...p.demographics, devices: p.demographics.devices.includes(device) ? p.demographics.devices.filter((d) => d !== device) : [...p.demographics.devices, device] },
  }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: form.name, description: form.description, status: form.status, estimatedSize: Number(form.estimatedSize) || 0,
        demographics: {
          ...form.demographics,
          ageMin: Number(form.demographics.ageMin), ageMax: Number(form.demographics.ageMax),
          locations: String(form.demographics.locations || '').split(',').map((s) => s.trim()).filter(Boolean),
          interests: String(form.demographics.interests || '').split(',').map((s) => s.trim()).filter(Boolean),
        },
      };
      if (initial?._id) await http.put(`/audiences/${initial._id}`, payload);
      else await http.post('/audiences', payload);
      toast(initial?._id ? 'Audience updated.' : 'Audience created.');
      onSaved();
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={initial?._id ? 'Edit audience' : 'New audience'} description="Define the segment once and reuse it in any campaign." width="max-w-2xl" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>{initial?._id ? 'Save audience' : 'Create audience'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Segment name" className="sm:col-span-2"><Input value={form.name} onChange={set('name')} placeholder="High-intent SaaS buyers" required /></Field>
        <Field label="Description" className="sm:col-span-2"><Input value={form.description} onChange={set('description')} placeholder="Who is in this segment and why" /></Field>
        <Field label="Age min"><Input type="number" min="13" max="100" value={form.demographics.ageMin} onChange={setDemo('ageMin')} /></Field>
        <Field label="Age max"><Input type="number" min="13" max="100" value={form.demographics.ageMax} onChange={setDemo('ageMax')} /></Field>
        <Field label="Gender"><Select value={form.demographics.gender} onChange={setDemo('gender')}><option value="all">All</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></Select></Field>
        <Field label="Income bracket"><Select value={form.demographics.income} onChange={setDemo('income')}><option value="any">Any</option><option value="low">Low</option><option value="middle">Middle</option><option value="high">High</option></Select></Field>
        <Field label="Locations" hint="Comma separated"><Input value={form.demographics.locations} onChange={setDemo('locations')} placeholder="United States, Canada" /></Field>
        <Field label="Interests" hint="Comma separated"><Input value={form.demographics.interests} onChange={setDemo('interests')} placeholder="B2B SaaS, Growth" /></Field>
        <Field label="Estimated size"><Input type="number" min="0" value={form.estimatedSize} onChange={set('estimatedSize')} /></Field>
        <Field label="Status"><Select value={form.status} onChange={set('status')}><option value="active">Active</option><option value="draft">Draft</option><option value="archived">Archived</option></Select></Field>
        <Field label="Devices" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {['mobile', 'desktop', 'tablet', 'connected_tv'].map((device) => (
              <button type="button" key={device} onClick={() => toggleDevice(device)} className={cx('rounded-lg border px-2.5 py-1.5 text-[12px] font-medium capitalize', form.demographics.devices.includes(device) ? 'border-iris-500 bg-iris-50 text-iris-800 dark:bg-iris-500/15 dark:text-iris-200' : 'border-ink-900/10 text-ink-600 dark:border-white/10 dark:text-[#b9b1d3]')}>{device.replace('_', ' ')}</button>
            ))}
          </div>
        </Field>
      </form>
    </Modal>
  );
}
