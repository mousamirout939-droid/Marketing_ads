import { useState } from 'react';
import { Check, Copy, Crown, Plus, ShieldCheck, Trash2, UserPlus, UsersRound } from 'lucide-react';
import { errorMessage, http, timeAgo, useAuth, useFetch } from '../lib/app.js';
import { Avatar, Badge, Button, Card, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

export default function Team() {
  const { user } = useAuth();
  const toast = useToast();
  const isOwner = user?.role === 'owner';
  const { data, loading, error, refresh } = useFetch('/team');
  const [invite, setInvite] = useState(false);
  const [assign, setAssign] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [inviteResult, setInviteResult] = useState(null);

  const remove = async () => {
    try {
      await http.delete(`/team/${confirmRemove._id}`);
      toast(`${confirmRemove.name} removed.`);
      setConfirmRemove(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const updateRole = async (member, role) => {
    try {
      await http.put(`/team/${member._id}`, { role });
      toast('Role updated.');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader title="Team management" subtitle="Invite people, assign campaigns and control what each role can change." actions={isOwner && <Button onClick={() => setInvite(true)}><UserPlus className="h-4 w-4" /> Add team member</Button>} />

      {error ? <ErrorState message={error} onRetry={refresh} /> : loading && !data ? <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div> : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <Avatar name={data.owner?.name} color={data.owner?.avatarColor} size={42} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold">{data.owner?.name} <Crown className="h-3.5 w-3.5 text-amber-500" /></p>
                  <p className="muted truncate text-[11.5px]">{data.owner?.email}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11.5px]"><Badge tone="iris">owner</Badge><span className="muted">{data.owner?.title}</span></div>
            </Card>

            {data.members.map((member) => (
              <Card key={member._id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={member.name} color={member.user?.avatarColor} size={38} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{member.name}</p>
                      <p className="muted truncate text-[11.5px]">{member.email}</p>
                    </div>
                  </div>
                  <Badge tone={member.status === 'active' ? 'mint' : 'amber'} dot>{member.status}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="slate">{member.title}</Badge>
                  <Badge tone="iris">{member.assignedCampaigns?.length || 0} campaigns</Badge>
                  {member.user?.lastLoginAt && <span className="muted text-[10.5px]">active {timeAgo(member.user.lastLoginAt)}</span>}
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-ink-900/[0.05] pt-3 dark:border-white/[0.06]">
                  <Select value={member.role} disabled={!isOwner} onChange={(e) => updateRole(member, e.target.value)} className="flex-1 py-1.5 text-[12px]">
                    <option value="admin">Admin</option><option value="manager">Manager</option><option value="viewer">Viewer</option>
                  </Select>
                  <Button variant="subtle" className="px-2 py-1.5 text-[11.5px]" onClick={() => setAssign(member)}>Assign</Button>
                  {isOwner && member.user?._id !== user?._id && <button className="btn-subtle h-8 w-8 rounded-lg p-0 text-rose-500" onClick={() => setConfirmRemove(member)} aria-label="Remove member"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              </Card>
            ))}
          </div>

          <Card className="mt-4 p-5">
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-iris-600" /><h2 className="font-display text-[15px] font-semibold">Role permissions</h2></div>
            <div className="mt-3 overflow-x-auto">
              <table className="data-table min-w-[620px]">
                <thead><tr><th>Capability</th><th>Owner</th><th>Admin</th><th>Manager</th><th>Viewer</th></tr></thead>
                <tbody>
                  {[['View dashboards and reports', 1, 1, 1, 1], ['Create and edit campaigns', 1, 1, 1, 0], ['Manage leads and audiences', 1, 1, 1, 0], ['Manage budgets', 1, 1, 1, 0], ['Delete records and manage team', 1, 1, 0, 0], ['Change company settings', 1, 1, 0, 0]].map(([label, ...cols]) => (
                    <tr key={label}><td className="text-[12.5px]">{label}</td>{cols.map((allowed, i) => <td key={i}>{allowed ? <Check className="h-4 w-4 text-mint-600" /> : <span className="text-ink-500/40">—</span>}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted mt-3 text-[11px]">{data.permissions.note}</p>
          </Card>
        </>
      )}

      <InviteModal open={invite} onClose={() => { setInvite(false); setInviteResult(null); }} result={inviteResult} setResult={setInviteResult} onSaved={refresh} />

      <Modal open={Boolean(assign)} onClose={() => setAssign(null)} title={`Assign campaigns to ${assign?.name || ''}`} description="Assignments also set the campaign owner field." footer={<Button variant="ghost" onClick={() => setAssign(null)}>Close</Button>}>
        <AssignmentPicker member={assign} campaigns={data?.campaigns || []} onSaved={() => { setAssign(null); refresh(); }} />
      </Modal>

      <Modal open={Boolean(confirmRemove)} onClose={() => setConfirmRemove(null)} title="Remove this team member?" description="Their sign-in is disabled and their campaign assignments are cleared. Campaigns are not deleted." footer={<><Button variant="ghost" onClick={() => setConfirmRemove(null)}>Cancel</Button><Button className="bg-rose-500 text-white hover:bg-rose-600" onClick={remove}>Remove member</Button></>}>
        <p className="text-sm">{confirmRemove?.name} will lose access to this workspace.</p>
      </Modal>
    </div>
  );
}

function InviteModal({ open, onClose, onSaved, result, setResult }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', role: 'manager', title: '' });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await http.post('/team', form);
      setResult(data);
      toast('Team member added.');
      onSaved();
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a team member" description="A temporary password is generated. Share it securely — it is shown only once."
      footer={result ? <Button onClick={onClose}>Done</Button> : <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}><UsersRound className="h-4 w-4" /> Add member</Button></>}>
      {result ? (
        <div className="space-y-3">
          <p className="text-sm">Share these credentials with <strong>{result.member?.name}</strong>:</p>
          {[['Email', result.signInEmail], ['Temporary password', result.temporaryPassword || 'Chosen when created']].map(([label, value]) => (
            <div key={label}>
              <p className="label">{label}</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-lg bg-iris-50 px-3 py-2 text-[12px] dark:bg-white/[0.06]">{value}</code>
                <button className="btn-subtle h-9 w-9 rounded-lg p-0" onClick={() => { navigator.clipboard?.writeText(value); toast('Copied.'); }} aria-label={`Copy ${label}`}><Copy className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
          <p className="muted text-[11.5px]">They should change this password from Settings after signing in.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><Input value={form.name} onChange={set('name')} required /></Field>
          <Field label="Work email"><Input type="email" value={form.email} onChange={set('email')} required /></Field>
          <Field label="Role"><Select value={form.role} onChange={set('role')}><option value="admin">Admin</option><option value="manager">Manager</option><option value="viewer">Viewer</option></Select></Field>
          <Field label="Job title"><Input value={form.title} onChange={set('title')} placeholder="Paid social manager" /></Field>
        </form>
      )}
    </Modal>
  );
}

function AssignmentPicker({ member, campaigns, onSaved }) {
  const toast = useToast();
  const [selected, setSelected] = useState((member?.assignedCampaigns || []).map((c) => c._id || c));
  const [busy, setBusy] = useState(false);

  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async () => {
    setBusy(true);
    try {
      await http.put(`/team/${member._id}/assignments`, { campaignIds: selected });
      toast('Campaign assignments saved.');
      onSaved();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {campaigns.map((campaign) => (
          <label key={campaign._id} className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-[12.5px]', selected.includes(campaign._id) ? 'border-iris-500/40 bg-iris-50 dark:bg-iris-500/10' : 'border-ink-900/[0.06] dark:border-white/[0.07]')}>
            <input type="checkbox" checked={selected.includes(campaign._id)} onChange={() => toggle(campaign._id)} className="accent-iris-600" />
            <span className="flex-1">{campaign.name}</span>
            <Badge tone="slate">{campaign.channel}</Badge>
          </label>
        ))}
        {!campaigns.length && <p className="muted text-[12.5px]">No campaigns available yet.</p>}
      </div>
      <div className="mt-4 flex justify-end"><Button onClick={save} loading={busy}><Plus className="h-4 w-4" /> Save assignments</Button></div>
    </div>
  );
}
