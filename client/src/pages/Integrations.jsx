import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FlaskConical,
  Inbox,
  Info,
  Mail,
  Plug,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { dateInput, errorMessage, http, money, num, timeAgo, useAuth, useFetch } from '../lib/app.js';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

const OUTBOX_STATUS = { queued: 'amber', sent: 'mint', failed: 'rose' };
const OUTBOX_TYPE = { budget_alert: 'Budget alert', weekly_digest: 'Weekly digest', test: 'Test email' };
const ENGAGEMENT_TONE = { success: 'mint', error: 'rose' };

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

function downloadText(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ */
/* Connect modal                                                       */
/* ------------------------------------------------------------------ */

function ConnectModal({ provider, sandboxAllowed, onClose, onSaved }) {
  const toast = useToast();
  const [mode, setMode] = useState('sandbox');
  const [accountId, setAccountId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [autoSync, setAutoSync] = useState(false);
  const [credentials, setCredentials] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!provider) return;
    setMode(!sandboxAllowed ? 'live' : provider.connected ? provider.mode : 'sandbox');
    setAccountId(provider.accountId || '');
    setAccountName(provider.accountName || '');
    setAutoSync(Boolean(provider.autoSync));
    setCredentials({});
    setError('');
  }, [provider, sandboxAllowed]);

  if (!provider) return null;
  const isLive = mode === 'live';

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await http.post(`/integrations/${provider.provider}/connect`, {
        mode,
        accountId: accountId.trim(),
        accountName: accountName.trim(),
        autoSync,
        credentials: isLive ? credentials : {},
      });
      toast(data.message || `${provider.name} saved.`, 'success');
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(provider)}
      onClose={() => (!busy ? onClose() : null)}
      title={`${provider.connected ? 'Update' : 'Connect'} ${provider.name}`}
      description={provider.description}
      width="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="connect-form" loading={busy}>{provider.connected ? 'Save changes' : 'Save connection'}</Button>
        </>
      }
    >
      <form id="connect-form" className="space-y-4" onSubmit={submit}>
        <div>
          <p className="label">Connection mode</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={!sandboxAllowed}
              onClick={() => setMode('sandbox')}
              className={cx(
                'rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
                mode === 'sandbox' ? 'border-iris-500 bg-iris-50 ring-2 ring-iris-500/20 dark:bg-iris-500/10' : 'border-ink-900/10 hover:border-iris-400 dark:border-white/10'
              )}
            >
              <span className="flex items-center gap-2 text-[13px] font-semibold"><FlaskConical className="h-4 w-4 text-iris-500" /> Sandbox</span>
              <span className="muted mt-1 block text-[11.5px] leading-relaxed">
                No credentials needed. Syncs generate clearly-labelled synthetic rows ({provider.name} schema) and never calls {provider.name}.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode('live')}
              className={cx(
                'rounded-xl border p-3 text-left transition',
                mode === 'live' ? 'border-iris-500 bg-iris-50 ring-2 ring-iris-500/20 dark:bg-iris-500/10' : 'border-ink-900/10 hover:border-iris-400 dark:border-white/10'
              )}
            >
              <span className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck className="h-4 w-4 text-mint-500" /> Live API</span>
              <span className="muted mt-1 block text-[11.5px] leading-relaxed">
                Calls the {provider.name} API with your credentials. Credentials are encrypted at rest and never returned by the API.
              </span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={provider.accountIdLabel || 'Account ID'} hint={isLive ? 'Sent with every sync request to select the account.' : 'Any label works in sandbox mode.'}>
            <Input value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder={provider.accountIdPlaceholder} maxLength={80} />
          </Field>
          <Field label="Display name (optional)">
            <Input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder={`${provider.name} account`} maxLength={80} />
          </Field>
        </div>

        {isLive && (
          <div className="space-y-3 rounded-xl border border-ink-900/[0.07] p-3.5 dark:border-white/[0.08]">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">Live credentials</p>
            {provider.credentialFields.map((f) => (
              <Field key={f.name} label={f.label} hint={f.hint}>
                <Input
                  type={f.secret ? 'password' : 'text'}
                  autoComplete="off"
                  spellCheck={false}
                  value={credentials[f.name] || ''}
                  onChange={(e) => setCredentials((c) => ({ ...c, [f.name]: e.target.value }))}
                  placeholder={provider.credentialSummary?.[f.name]?.hint ? `Saved ${provider.credentialSummary[f.name].hint} — leave blank to keep` : (f.secret ? '••••••••' : '')}
                />
              </Field>
            ))}
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-500 dark:text-[#8f87aa]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Stored with AES-256-GCM. Only admins can change credentials; other members see masked hints.
            </p>
            {provider.docsUrl && (
              <a href={provider.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300">
                {provider.name} API documentation <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {!isLive && (
          <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-3 text-[11.5px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Sandbox rows are generated locally and stored with source “demo” and campaign names prefixed “[Sandbox]”. They are never presented as real {provider.name} data.
          </p>
        )}

        <label className="flex items-start gap-2.5 rounded-xl border border-ink-900/[0.07] p-3 dark:border-white/[0.08]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-iris-600" checked={autoSync} onChange={(e) => setAutoSync(e.target.checked)} disabled={!isLive} />
          <span>
            <span className="block text-[12.5px] font-semibold">Auto-sync daily</span>
            <span className="muted block text-[11.5px]">The scheduler pulls yesterday and today once per pass (default every 15 minutes). {!isLive ? 'Available for live connections only.' : ''}</span>
          </span>
        </label>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-50 p-3 text-[12.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Sync modal                                                          */
/* ------------------------------------------------------------------ */

function SyncModal({ provider, onClose, onDone }) {
  const [since, setSince] = useState(daysAgo(6));
  const [until, setUntil] = useState(dateInput(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!provider) return;
    setSince(daysAgo(6));
    setUntil(dateInput(new Date()));
    setError('');
  }, [provider]);

  if (!provider) return null;

  const run = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await http.post(`/integrations/${provider.provider}/sync`, { since, until });
      onDone(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(provider)}
      onClose={() => (!busy ? onClose() : null)}
      title={`Sync ${provider.name}`}
      description={
        provider.mode === 'sandbox'
          ? 'Sandbox sync: synthetic rows will be generated and labelled as demo data.'
          : `Live sync: campaign insights will be pulled from the ${provider.name} API for the selected window.`
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" form="sync-form" loading={busy}><RefreshCw className="h-4 w-4" /> Run sync</Button>
        </>
      }
    >
      <form id="sync-form" className="space-y-4" onSubmit={run}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="From" hint="Inclusive, UTC">
            <Input type="date" value={since} max={until} onChange={(e) => setSince(e.target.value)} required />
          </Field>
          <Field label="To" hint="Maximum window: 92 days">
            <Input type="date" value={until} min={since} max={dateInput(new Date())} onChange={(e) => setUntil(e.target.value)} required />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          {[[6, 'Last 7 days'], [13, 'Last 14 days'], [29, 'Last 30 days']].map(([days, label]) => (
            <button
              key={days}
              type="button"
              onClick={() => { setSince(daysAgo(days)); setUntil(dateInput(new Date())); }}
              className="rounded-full border border-ink-900/10 px-3 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:border-iris-400 hover:text-iris-700 dark:border-white/10 dark:text-[#b9b1d3]"
            >
              {label}
            </button>
          ))}
        </div>
        <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-500 dark:text-[#8f87aa]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Rows are matched to campaigns by external ID first, then by name. Unknown campaigns are created automatically
          {provider.mode === 'sandbox' ? ' with the “[Sandbox]” prefix and demo flag.' : '.'} Re-running the same window updates existing rows instead of duplicating them.
        </p>
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-50 p-3 text-[12.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Provider card                                                       */
/* ------------------------------------------------------------------ */

function ProviderCard({ provider, isAdmin, canWrite, onConnect, onSync, onTest, onDisconnect, testing }) {
  const p = provider;
  const hintEntries = Object.entries(p.credentialSummary || {});
  return (
    <Card className="flex flex-col overflow-hidden" data-testid={`provider-${p.provider}`}>
      <span className="h-1 w-full" style={{ background: p.color }} aria-hidden="true" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl font-display text-[15px] font-bold text-white" style={{ background: p.color }}>
              {p.name.slice(0, 1)}
            </span>
            <div>
              <h2 className="font-display text-[15px] font-semibold">{p.name}</h2>
              <p className="text-[11px] text-ink-500 dark:text-[#9d95b8]">Source: {p.provider}</p>
            </div>
          </div>
          {p.connected ? (
            <div className="flex flex-wrap justify-end gap-1.5">
              <Badge tone={p.mode === 'live' ? 'mint' : 'iris'} dot>{p.mode === 'live' ? 'Live API' : 'Sandbox'}</Badge>
              <Badge tone="mint">Connected</Badge>
            </div>
          ) : (
            <Badge tone="slate">Not connected</Badge>
          )}
        </div>

        <p className="muted mt-3 text-[12.5px] leading-relaxed">{p.description}</p>

        {p.connected && (
          <div className="mt-4 space-y-2 rounded-xl bg-canvas/70 p-3.5 text-[12px] dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink-500 dark:text-[#9d95b8]">Account</span>
              <span className="font-semibold">{p.accountName || p.accountId || '—'}{p.accountName && p.accountId ? ` · ${p.accountId}` : ''}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink-500 dark:text-[#9d95b8]">Last sync</span>
              <span className="font-medium">
                {p.lastSyncAt ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Badge tone={ENGAGEMENT_TONE[p.lastSyncStatus] || 'slate'}>{p.lastSyncStatus || 'never'}</Badge>
                    {timeAgo(p.lastSyncAt)}
                  </span>
                ) : 'Never synced'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink-500 dark:text-[#9d95b8]">Auto-sync</span>
              <span className="font-medium">{p.autoSync ? 'Daily (live only)' : 'Off'}</span>
            </div>
            {p.mode === 'live' && hintEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {hintEntries.map(([key, value]) => (
                  <span key={key} className="rounded-md bg-ink-900/[0.05] px-1.5 py-0.5 font-mono text-[10.5px] text-ink-600 dark:bg-white/[0.07] dark:text-[#c9c2e0]">
                    {key}: {value.hint || 'saved'}
                  </span>
                ))}
              </div>
            )}
            {p.lastError && (
              <p className="flex items-start gap-1.5 rounded-lg bg-rose-50 p-2 text-[11.5px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p.lastError}
              </p>
            )}
          </div>
        )}

        {p.logs?.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {p.logs.map((log) => (
              <li key={log._id} className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', log.status === 'success' ? 'bg-mint-500' : 'bg-rose-500')} />
                  <span className="truncate text-ink-600 dark:text-[#b9b1d3]">
                    {log.mode} · {log.records} row{log.records === 1 ? '' : 's'}
                    {log.createdCampaigns ? ` · ${log.createdCampaigns} new campaign${log.createdCampaigns === 1 ? '' : 's'}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-ink-500/80 dark:text-[#8f87aa]">{timeAgo(log.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap gap-2 pt-1">
          {canWrite && p.connected && (
            <Button onClick={() => onSync(p)} data-testid={`sync-${p.provider}`}><RefreshCw className="h-4 w-4" /> Sync</Button>
          )}
          {isAdmin && p.connected && (
            <Button variant="secondary" onClick={() => onTest(p)} loading={testing === p.provider} data-testid={`test-${p.provider}`}>Test connection</Button>
          )}
          {isAdmin && (
            <Button variant={p.connected ? 'ghost' : 'secondary'} onClick={() => onConnect(p)} data-testid={`connect-${p.provider}`}>
              <Plug className="h-4 w-4" /> {p.connected ? 'Edit connection' : 'Connect'}
            </Button>
          )}
          {isAdmin && p.connected && (
            <Button variant="ghost" className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={() => onDisconnect(p)} data-testid={`disconnect-${p.provider}`}>
              <Trash2 className="h-4 w-4" /> Disconnect
            </Button>
          )}
        </div>
        {!isAdmin && <p className="mt-3 text-[11px] text-ink-500 dark:text-[#8f87aa]">Only admins and the owner can connect, test or disconnect providers.</p>}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Integrations() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = ['owner', 'admin'].includes(user?.role);
  const canWrite = ['owner', 'admin', 'manager'].includes(user?.role);

  const { data, loading, error, refresh } = useFetch('/integrations');
  const [connectFor, setConnectFor] = useState(null);
  const [syncFor, setSyncFor] = useState(null);
  const [disconnectFor, setDisconnectFor] = useState(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [testing, setTesting] = useState('');
  const [notice, setNotice] = useState(null);
  const noticeRef = useRef(null);

  const showNotice = (tone, title, lines = []) => {
    setNotice({ tone, title, lines });
    setTimeout(() => noticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };

  const testProvider = async (p) => {
    setTesting(p.provider);
    try {
      const { data: res } = await http.post(`/integrations/${p.provider}/test`);
      toast(res.message, res.ok ? 'success' : 'error');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setTesting('');
    }
  };

  const disconnect = async () => {
    if (!disconnectFor) return;
    setDisconnecting(true);
    try {
      const { data: res } = await http.delete(`/integrations/${disconnectFor.provider}`);
      toast(res.message, 'success');
      setDisconnectFor(null);
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDisconnecting(false);
    }
  };

  const syncDone = (res) => {
    setSyncFor(null);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      showNotice('success', `${res.provider === 'google_ads' ? 'Google Ads' : 'Meta Ads'} ${res.mode} sync finished`, [
        `${res.records} metric row${res.records === 1 ? '' : 's'} written (${res.dateFrom} → ${res.dateTo}).`,
        `${res.createdCampaigns} campaign${res.createdCampaigns === 1 ? '' : 's'} created, ${res.matchedCampaigns} matched, ${res.skipped || 0} row${res.skipped === 1 ? '' : 's'} skipped.`,
        res.message,
      ]);
    } else {
      showNotice('error', 'Sync failed', [res.message]);
    }
    refresh();
  };

  return (
    <div>
      <PageHeader
        title="Integrations & data"
        subtitle="Connect Google Ads or Meta Ads, import CSV metrics, and watch incoming data clearly labelled by source."
        actions={
          <Button variant="secondary" onClick={refresh} loading={loading && !data}><RefreshCw className="h-4 w-4" /> Refresh</Button>
        }
      />

      {notice && (
        <div
          ref={noticeRef}
          data-testid="integration-notice"
          className={cx(
            'mb-4 rounded-2xl border p-4',
            notice.tone === 'success' ? 'border-mint-500/30 bg-mint-500/[0.07]' : 'border-rose-500/30 bg-rose-50 dark:bg-rose-500/10'
          )}
        >
          <div className="flex items-start gap-2.5">
            {notice.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint-600 dark:text-mint-400" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold">{notice.title}</p>
              <ul className="mt-1 space-y-0.5 text-[12px] leading-relaxed text-ink-600 dark:text-[#c9c2e0]">
                {notice.lines.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </div>
            <button className="text-[11.5px] font-semibold text-ink-500 hover:underline dark:text-[#a49dc0]" onClick={() => setNotice(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {error && <ErrorState message={error} onRetry={refresh} />}
      {loading && !data && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-[280px]" />)}</div>
          <Skeleton className="h-[220px]" />
        </div>
      )}

      {data && (
        <>
          {/* Providers */}
          <div className="grid gap-4 lg:grid-cols-2">
            {data.providers.map((p) => (
              <ProviderCard
                key={p.provider}
                provider={p}
                isAdmin={isAdmin}
                canWrite={canWrite}
                testing={testing}
                onConnect={(prov) => setConnectFor(prov)}
                onSync={(prov) => setSyncFor(prov)}
                onTest={testProvider}
                onDisconnect={(prov) => setDisconnectFor(prov)}
              />
            ))}
          </div>

          {/* Data provenance */}
          <Card className="mt-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold">Where your metrics come from</h2>
                <p className="muted mt-0.5 text-[11.5px]">Every metric row records its source. Sandbox syncs and the seeded workspace are stored as “demo”; CSV uploads as “manual”.</p>
              </div>
              <Badge tone="iris">Source breakdown</Badge>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {[
                ['demo', 'Demo / sandbox', 'iris'],
                ['manual', 'CSV upload', 'blue'],
                ['google_ads', 'Google Ads API', 'mint'],
                ['meta_ads', 'Meta Ads API', 'mint'],
              ].map(([key, label, tone]) => {
                const s = data.sources[key] || { rows: 0, spend: 0, revenue: 0 };
                return (
                  <div key={key} className="rounded-xl border border-ink-900/[0.06] px-3.5 py-3 dark:border-white/[0.08]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11.5px] font-semibold">{label}</p>
                      {s.rows > 0 && <Badge tone={tone}>in use</Badge>}
                    </div>
                    <p className="mt-1.5 font-display text-[19px] font-semibold leading-none">{num(s.rows)} <span className="text-[11px] font-normal text-ink-500 dark:text-[#9d95b8]">rows</span></p>
                    <p className="muted mt-1.5 text-[11px]">{money(s.spend)} spend · {money(s.revenue)} revenue</p>
                  </div>
                );
              })}
              <div className="rounded-xl bg-canvas/70 px-3.5 py-3 text-[11.5px] leading-relaxed dark:bg-white/[0.03]">
                <p className="font-semibold">Live API rows</p>
                <p className="muted mt-1">
                  Google {num(data.liveMetrics.google_ads.rows)} · Meta {num(data.liveMetrics.meta_ads.rows)}. Live rows appear only after a real connection syncs successfully.
                </p>
              </div>
            </div>
          </Card>

          <CsvImport data={data} canWrite={canWrite} onImported={refresh} />

          <OutboxPanel isAdmin={isAdmin} />

          <Card className="mt-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[15px] font-semibold">Recent sync activity</h2>
                <p className="muted mt-0.5 text-[11.5px]">Latest 12 sync and import runs across all providers.</p>
              </div>
              <Badge tone="slate">{data.logs.length} shown</Badge>
            </div>
            {data.logs.length === 0 ? (
              <p className="muted mt-4 rounded-xl border border-dashed border-ink-900/12 px-4 py-6 text-center text-[12.5px] dark:border-white/12">
                No syncs yet. Connect a provider in sandbox mode and run a sync, or import a CSV above.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-[12.5px]">
                  <thead className="text-[10.5px] uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">
                    <tr>
                      <th className="px-2 py-2 font-semibold">When</th>
                      <th className="px-2 py-2 font-semibold">Source</th>
                      <th className="px-2 py-2 font-semibold">Mode</th>
                      <th className="px-2 py-2 font-semibold">Status</th>
                      <th className="px-2 py-2 text-right font-semibold">Rows</th>
                      <th className="px-2 py-2 text-right font-semibold">New campaigns</th>
                      <th className="px-2 py-2 font-semibold">Window</th>
                      <th className="px-2 py-2 font-semibold">By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.logs.map((log) => (
                      <tr key={log._id} className="border-t border-ink-900/[0.05] dark:border-white/[0.06]">
                        <td className="whitespace-nowrap px-2 py-2.5" title={new Date(log.createdAt).toLocaleString()}>{timeAgo(log.createdAt)}</td>
                        <td className="px-2 py-2.5 font-medium">{log.provider === 'google_ads' ? 'Google Ads' : log.provider === 'meta_ads' ? 'Meta Ads' : 'CSV upload'}</td>
                        <td className="px-2 py-2.5"><Badge tone={log.mode === 'live' ? 'mint' : log.mode === 'sandbox' ? 'iris' : 'blue'}>{log.mode}</Badge></td>
                        <td className="px-2 py-2.5"><Badge tone={log.status === 'success' ? 'mint' : 'rose'}>{log.status}</Badge></td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{num(log.records)}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{log.createdCampaigns || 0}</td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-ink-500 dark:text-[#a49dc0]">
                          {log.dateFrom ? `${dateInput(log.dateFrom)} → ${dateInput(log.dateTo)}` : '—'}
                        </td>
                        <td className="px-2 py-2.5 text-ink-500 dark:text-[#a49dc0]">{log.userName || (log.triggeredBy === 'scheduler' ? 'Scheduler' : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <ConnectModal
        provider={connectFor}
        sandboxAllowed={data?.sandboxAllowed !== false}
        onClose={() => setConnectFor(null)}
        onSaved={() => { setConnectFor(null); refresh(); }}
      />
      <SyncModal provider={syncFor} onClose={() => setSyncFor(null)} onDone={syncDone} />
      <Modal
        open={Boolean(disconnectFor)}
        onClose={() => (!disconnecting ? setDisconnectFor(null) : null)}
        title={`Disconnect ${disconnectFor?.name || 'provider'}?`}
        description="Credentials are deleted and scheduled syncs stop. Metrics already synced stay in your workspace."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDisconnectFor(null)} disabled={disconnecting}>Cancel</Button>
            <Button variant="danger" onClick={disconnect} loading={disconnecting}>Disconnect</Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-ink-600 dark:text-[#c9c2e0]">
          Previously synced campaigns and metrics are kept. You can reconnect at any time.
        </p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

function CsvImport({ data, canWrite, onImported }) {
  const toast = useToast();
  const [csv, setCsv] = useState('');
  const [createMissing, setCreateMissing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const columns = data.csvColumns || [];

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setCsv(text);
      setResult(null);
      setError('');
      toast(`${file.name} loaded (${Math.max(1, text.split(/\r?\n/).filter(Boolean).length - 1)} data rows). Click Import CSV to validate.`, 'info');
    } catch {
      setError('Could not read that file. Please choose a plain-text .csv file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data: res } = await http.post('/integrations/import/csv', { csv, createMissing });
      setResult(res);
      toast(res.message, res.ok ? 'success' : 'error');
      onImported();
    } catch (e) {
      setError(errorMessage(e));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-mint-400 to-[#1fa8ff] text-white shadow-[0_10px_18px_-10px_rgba(46,203,149,.85)]">
            <FileSpreadsheet className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-[15px] font-semibold">CSV import</h2>
            <p className="muted mt-0.5 text-[11.5px]">
              Bring in daily campaign metrics from any platform. Rows are validated line by line, stored with source “manual”, and re-imports update the same campaign/date rows.
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => downloadText('orbit-metrics-template.csv', data.csvTemplate)} data-testid="csv-template">
          <Download className="h-4 w-4" /> Download template
        </Button>
      </div>

      {canWrite ? (
        <form className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]" onSubmit={submit}>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="csv-text" className="label !mb-0">CSV data (first row must be a header)</label>
              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={onFile} id="csv-file" />
                <Button type="button" variant="ghost" className="h-8 px-2.5 text-[11.5px]" onClick={() => fileRef.current?.click()}>
                  <Upload className="h-3.5 w-3.5" /> Choose file
                </Button>
                {csv && (
                  <Button type="button" variant="ghost" className="h-8 px-2.5 text-[11.5px]" onClick={() => { setCsv(''); setResult(null); setError(''); }}>
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <textarea
              id="csv-text"
              data-testid="csv-text"
              value={csv}
              onChange={(e) => { setCsv(e.target.value); setError(''); }}
              placeholder={data.csvTemplate}
              spellCheck={false}
              rows={8}
              className="input min-h-[190px] w-full resize-y font-mono text-[11.5px] leading-relaxed"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {columns.map((col, i) => (
                <span key={col} className={cx('rounded-md px-1.5 py-0.5 font-mono text-[10.5px]', i < 3 ? 'bg-iris-500/10 text-iris-700 dark:text-iris-300' : 'bg-ink-900/[0.05] text-ink-600 dark:bg-white/[0.07] dark:text-[#c9c2e0]')}>
                  {col}{i < 3 ? '*' : ''}
                </span>
              ))}
            </div>
            <p className="muted mt-1.5 text-[11px]">* Required: campaign, channel and date (YYYY-MM-DD). Channel must be one of google, facebook, instagram, linkedin, youtube or email. Numbers must be non-negative; blank numeric cells count as 0.</p>
          </div>

          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2.5 rounded-xl border border-ink-900/[0.07] p-3 dark:border-white/[0.08]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-iris-600" checked={createMissing} onChange={(e) => setCreateMissing(e.target.checked)} />
              <span>
                <span className="block text-[12.5px] font-semibold">Create missing campaigns</span>
                <span className="muted block text-[11.5px] leading-relaxed">If a campaign name in the file doesn't exist yet, create it in the listed channel with budget set to 125% of imported spend.</span>
              </span>
            </label>
            <Button type="submit" loading={busy} disabled={!csv.trim()} data-testid="csv-import">
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <p className="muted text-[11px] leading-relaxed">Up to 5,000 rows per import. Everything runs inside your workspace; files are not sent anywhere else.</p>
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-50 p-3 text-[12px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </div>
            )}
          </div>
        </form>
      ) : (
        <p className="muted mt-4 rounded-xl border border-dashed border-ink-900/12 px-4 py-5 text-center text-[12.5px] dark:border-white/12">
          Managers, admins and the owner can import CSV data. You can download the template and ask a teammate with manager access to upload it.
        </p>
      )}

      {result && (
        <div className="mt-4 rounded-xl border border-ink-900/[0.07] p-4 dark:border-white/[0.08]" data-testid="csv-result">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-[13px] font-semibold">
              {result.ok ? <CheckCircle2 className="h-4 w-4 text-mint-600 dark:text-mint-400" /> : <CircleAlert className="h-4 w-4 text-amber-500" />}
              Import finished
            </p>
            <Badge tone={result.errorCount ? 'amber' : 'mint'}>{result.errorCount ? `${result.errorCount} row issue${result.errorCount === 1 ? '' : 's'}` : 'Clean import'}</Badge>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Rows imported', num(result.imported), 'mint'],
              ['Campaigns created', num(result.createdCampaigns), 'iris'],
              ['Existing campaigns matched', num(result.matchedCampaigns), 'blue'],
              ['Rows skipped', num(result.skipped), result.skipped ? 'amber' : 'slate'],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-xl bg-canvas/70 px-3 py-2.5 dark:bg-white/[0.03]">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-500 dark:text-[#9d95b8]">{label}</p>
                <p className={cx('mt-0.5 font-display text-lg font-semibold', tone === 'amber' ? 'text-amber-600 dark:text-amber-400' : '')}>{value}</p>
              </div>
            ))}
          </div>
          {result.dateFrom && <p className="muted mt-2 text-[11.5px]">Date range: {result.dateFrom} → {result.dateTo}</p>}
          {result.errors?.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-xl border border-amber-500/25">
              <table className="w-full min-w-[460px] text-left text-[12px]">
                <thead className="bg-amber-50 text-[10.5px] uppercase tracking-wide text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  <tr><th className="px-3 py-2 font-semibold">Line</th><th className="px-3 py-2 font-semibold">Why it was skipped</th></tr>
                </thead>
                <tbody>
                  {result.errors.map((err, i) => (
                    <tr key={i} className="border-t border-amber-500/15">
                      <td className="px-3 py-2 tabular-nums">{err.row || '—'}</td>
                      <td className="px-3 py-2">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Email outbox                                                        */
/* ------------------------------------------------------------------ */

function OutboxPanel({ isAdmin }) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [busy, setBusy] = useState('');
  const [viewing, setViewing] = useState(null);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: '8' });
    if (status) params.set('status', status);
    if (type) params.set('type', type);
    return params.toString();
  }, [page, status, type]);

  const { data, loading, error, refresh } = useFetch(`/outbox?${query}`, { deps: [query] });

  useEffect(() => { setPage(1); }, [status, type]);

  const act = async (kind, id) => {
    setBusy(kind + (id || ''));
    try {
      let res;
      if (kind === 'test') res = await http.post('/outbox/test');
      else if (kind === 'digest') res = await http.post('/outbox/digest');
      else if (kind === 'process') res = await http.post('/outbox/process');
      else res = await http.post(`/outbox/${id}/retry`);
      const { data: out } = res;
      toast(out.message, out.ok === false ? 'error' : 'success');
      refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy('');
    }
  };

  const schedule = data?.schedule;
  const summary = data?.summary || { queued: 0, sent: 0, failed: 0 };

  return (
    <Card className="mt-4 p-5" data-testid="outbox-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-coral-500 text-white shadow-[0_10px_18px_-10px_rgba(255,138,61,.85)]">
            <Mail className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-[15px] font-semibold">Email outbox & scheduler</h2>
            <p className="muted mt-0.5 text-[11.5px]">
              Every email Orbit sends — budget alerts, the weekly digest and test messages — is queued here first, then delivered by the background scheduler.
            </p>
          </div>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => act('test')} loading={busy === 'test'} data-testid="outbox-test">Send test email</Button>
            <Button variant="secondary" onClick={() => act('digest')} loading={busy === 'digest'} data-testid="outbox-digest">Queue weekly digest</Button>
            <Button onClick={() => act('process')} loading={busy === 'process'} data-testid="outbox-process"><Send className="h-4 w-4" /> Process queue</Button>
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ['Queued', num(summary.queued), 'amber'],
          ['Sent', num(summary.sent), 'mint'],
          ['Failed', num(summary.failed), 'rose'],
        ].map(([label, value, tone]) => (
          <div key={label} className="rounded-xl border border-ink-900/[0.06] px-3.5 py-3 dark:border-white/[0.08]">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-500 dark:text-[#9d95b8]">{label}</p>
            <p className={cx('mt-1 font-display text-[21px] font-semibold leading-none', tone === 'amber' && 'text-amber-600 dark:text-amber-400', tone === 'mint' && 'text-mint-600 dark:text-mint-400', tone === 'rose' && 'text-rose-500')}>{value}</p>
          </div>
        ))}
        <div className="rounded-xl border border-ink-900/[0.06] px-3.5 py-3 dark:border-white/[0.08] sm:col-span-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-ink-500 dark:text-[#9d95b8]">Delivery schedule</p>
          {schedule ? (
            <div className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> {schedule.enabled ? `Every ${schedule.intervalMinutes} min` : 'Background scheduler off'}</span>
                <Badge tone={schedule.transport === 'smtp' ? 'mint' : 'amber'}>{schedule.transport === 'smtp' ? 'SMTP transport' : 'Console transport'}</Badge>
              </p>
              <p className="muted">
                Weekly digest: {schedule.digestDay} · next run {new Date(schedule.nextDigestAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                {schedule.transport === 'console' ? ' · without SMTP_HOST set, “sent” mail is rendered to the server log and kept here.' : ''}
              </p>
            </div>
          ) : (
            <Skeleton className="mt-2 h-8 w-3/4" />
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter outbox by status" className="h-9 w-[140px] py-1.5 text-[12.5px]">
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
          </Select>
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter outbox by type" className="h-9 w-[160px] py-1.5 text-[12.5px]">
            <option value="">All types</option>
            <option value="budget_alert">Budget alert</option>
            <option value="weekly_digest">Weekly digest</option>
            <option value="test">Test email</option>
          </Select>
        </div>
        <Button variant="ghost" className="h-9" onClick={refresh} loading={loading && !data}><RefreshCw className="h-4 w-4" /> Refresh outbox</Button>
      </div>

      {error && <ErrorState message={error} onRetry={refresh} />}

      <div className="mt-3">
        {loading && !data && <Skeleton className="h-[160px]" />}
        {data && data.items.length === 0 && (
          <div className="rounded-xl border border-dashed border-ink-900/12 px-4 py-8 text-center dark:border-white/12">
            <Inbox className="mx-auto h-5 w-5 text-ink-400" />
            <p className="mt-2 text-[13px] font-semibold">{status || type ? 'No emails match these filters' : 'Outbox is empty'}</p>
            <p className="muted mx-auto mt-1 max-w-md text-[12px] leading-relaxed">
              {status || type
                ? 'Try clearing the filters.'
                : 'Budget alerts are queued when a campaign crosses its alert threshold. The weekly digest is queued automatically every Monday (UTC) for owners and admins.'}
            </p>
          </div>
        )}
        {data && data.items.length > 0 && (
          <ul className="divide-y divide-ink-900/[0.06] overflow-hidden rounded-xl border border-ink-900/[0.06] dark:divide-white/[0.07] dark:border-white/[0.08]">
            {data.items.map((email) => (
              <li key={email._id} className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13px] font-semibold">{email.subject}</p>
                    <Badge tone={OUTBOX_STATUS[email.status] || 'slate'}>{email.status}</Badge>
                    <Badge tone="slate">{OUTBOX_TYPE[email.type] || email.type}</Badge>
                  </div>
                  <p className="muted mt-0.5 truncate text-[11.5px]">To {email.to} · {email.transport || 'not sent yet'} transport · {email.sentAt ? `sent ${timeAgo(email.sentAt)}` : `queued ${timeAgo(email.createdAt)}`}{email.attempts > 1 ? ` · ${email.attempts} attempts` : ''}</p>
                  {email.error && <p className="mt-1 text-[11.5px] text-rose-600 dark:text-rose-400">{email.error}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" className="h-8 px-2.5 text-[11.5px]" onClick={() => setViewing(email)}>View</Button>
                  {isAdmin && email.status !== 'sent' && (
                    <Button variant="ghost" className="h-8 px-2.5 text-[11.5px]" onClick={() => act('retry', email._id)} loading={busy === `retry${email._id}`} data-testid={`outbox-retry-${email._id}`}>
                      <RotateCcw className="h-3.5 w-3.5" /> Retry
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data && data.pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-[12px]">
          <span className="muted">Page {data.page} of {data.pages} · {data.total} email{data.total === 1 ? '' : 's'}</span>
          <div className="flex gap-1.5">
            <Button variant="secondary" className="h-8 px-3 text-[12px]" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
            <Button variant="secondary" className="h-8 px-3 text-[12px]" disabled={page >= data.pages} onClick={() => setPage((p) => Math.min(data.pages, p + 1))}>Next</Button>
          </div>
        </div>
      )}

      {!isAdmin && <p className="mt-3 text-[11px] text-ink-500 dark:text-[#8f87aa]">Sending test emails, queueing digests, processing the queue and retries are restricted to admins and the owner.</p>}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.subject || 'Email'}
        description={viewing ? `To ${viewing.to} · ${viewing.type} · ${viewing.status}` : ''}
        width="max-w-2xl"
      >
        {viewing && (
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge tone={OUTBOX_STATUS[viewing.status] || 'slate'}>{viewing.status}</Badge>
              <Badge tone="slate">{viewing.transport || 'not sent'} transport</Badge>
              <Badge tone="slate">{viewing.attempts} attempt{viewing.attempts === 1 ? '' : 's'}</Badge>
            </div>
            {viewing.error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-[12px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{viewing.error}</p>}
            <pre className="mt-3 max-h-[340px] overflow-auto whitespace-pre-wrap rounded-xl bg-canvas/80 p-4 font-sans text-[12.5px] leading-relaxed text-ink-700 dark:bg-white/[0.04] dark:text-[#d6d0ea]">{viewing.body || viewing.preview}</pre>
          </div>
        )}
      </Modal>
    </Card>
  );
}
