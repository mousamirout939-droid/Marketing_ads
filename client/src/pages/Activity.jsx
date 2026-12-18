import { useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { timeAgo, useFetch } from '../lib/app.js';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Select, Skeleton, cx } from '../components/ui.jsx';

const PREFIX_META = {
  campaign: { label: 'Campaign', tone: 'iris' },
  lead: { label: 'Lead', tone: 'teal' },
  budget: { label: 'Budget', tone: 'amber' },
  integration: { label: 'Integration', tone: 'blue' },
  data: { label: 'Data import', tone: 'mint' },
  email: { label: 'Email', tone: 'slate' },
  digest: { label: 'Digest', tone: 'iris' },
  auth: { label: 'Account', tone: 'slate' },
  team: { label: 'Team', tone: 'orange' },
  settings: { label: 'Settings', tone: 'slate' },
  audience: { label: 'Audience', tone: 'mint' },
  report: { label: 'Report', tone: 'blue' },
};

const prefixOf = (action = '') => action.split('.')[0];
const metaFor = (action) => PREFIX_META[prefixOf(action)] || { label: prefixOf(action) || 'Activity', tone: 'slate' };

const LABELS = {
  'campaign.created': 'Campaign created',
  'campaign.updated': 'Campaign updated',
  'campaign.deleted': 'Campaign deleted',
  'campaign.status_changed': 'Campaign status changed',
  'budget.shift_applied': 'Budget reallocated',
  'integration.connected': 'Integration connected',
  'integration.disconnected': 'Integration disconnected',
  'integration.tested': 'Connection tested',
  'integration.synced': 'Sync completed',
  'data.imported': 'CSV imported',
  'email.test_sent': 'Test email sent',
  'digest.queued': 'Weekly digest queued',
  'auth.login': 'Signed in',
  'auth.registered': 'Workspace created',
};

function humanize(action = '') {
  if (LABELS[action]) return LABELS[action];
  const rest = action.split('.').slice(1).join(' ').replace(/_/g, ' ');
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : action;
}

function exactTime(value) {
  return new Date(value).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function Activity() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { setPage(1); }, [debounced, action, entityType]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (debounced) params.set('search', debounced);
    if (action) params.set('action', action);
    if (entityType) params.set('entityType', entityType);
    return params.toString();
  }, [page, debounced, action, entityType]);

  const { data, loading, error, refresh } = useFetch(`/activity?${query}`, { deps: [query] });

  // Group the full action list into readable prefixes (campaign, budget, integration, …) for the filter.
  const [knownPrefixes, setKnownPrefixes] = useState([]);
  const [knownEntities, setKnownEntities] = useState([]);
  useEffect(() => {
    if (!data?.filters) return;
    setKnownPrefixes((prev) => Array.from(new Set([...prev, ...data.filters.actions.map(prefixOf)])).sort());
    setKnownEntities((prev) => Array.from(new Set([...prev, ...data.filters.entityTypes])).sort());
  }, [data]);

  const filtersActive = Boolean(debounced || action || entityType);
  const clearFilters = () => { setSearch(''); setDebounced(''); setAction(''); setEntityType(''); };

  return (
    <div>
      <PageHeader
        title="Activity log"
        subtitle="An audit trail of who changed what across campaigns, budgets, data syncs, emails and workspace settings."
        actions={<Button variant="secondary" onClick={refresh} loading={loading && !data}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <Card className="p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search summaries, people or actions…"
                  aria-label="Search activity"
                  className="pl-9 pr-9"
                  data-testid="activity-search"
                />
                {search && (
                  <button className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700 dark:hover:text-white" onClick={() => setSearch('')} aria-label="Clear search">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action" className="sm:w-[180px]" data-testid="activity-action">
                <option value="">All actions</option>
                {knownPrefixes.map((prefix) => (
                  <option key={prefix} value={prefix}>{metaFor(prefix).label}</option>
                ))}
              </Select>
              <Select value={entityType} onChange={(e) => setEntityType(e.target.value)} aria-label="Filter by entity type" className="sm:w-[160px]" data-testid="activity-entity">
                <option value="">All record types</option>
                {knownEntities.map((entity) => (
                  <option key={entity} value={entity}>{entity}</option>
                ))}
              </Select>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-500 dark:text-[#9d95b8]">
              <span>
                {data ? <><strong className="font-semibold text-ink-700 dark:text-white">{data.total}</strong> event{data.total === 1 ? '' : 's'}{filtersActive ? ' match your filters' : ' recorded in this workspace'}</> : 'Loading activity…'}
              </span>
              {filtersActive && (
                <button className="font-semibold text-iris-700 hover:underline dark:text-iris-300" onClick={clearFilters}>Clear filters</button>
              )}
            </div>
          </Card>

          <div className="mt-4">
            {error && <ErrorState message={error} onRetry={refresh} />}
            {loading && !data && (
              <Card className="divide-y divide-ink-900/[0.05] p-2 dark:divide-white/[0.06]">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3 p-3">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-3.5 w-24" />
                      <Skeleton className="h-3.5 w-3/4" />
                    </div>
                  </div>
                ))}
              </Card>
            )}
            {data && data.items.length === 0 && (
              <Card>
                <EmptyState
                  icon={History}
                  title={filtersActive ? 'No activity matches these filters' : 'No activity recorded yet'}
                  description={filtersActive ? 'Try a different search term or clear the filters to see the full audit trail.' : 'Create a campaign, import data or send a test email and it will show up here.'}
                  action={filtersActive ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : null}
                />
              </Card>
            )}
            {data && data.items.length > 0 && (
              <Card className="overflow-hidden">
                <ol className="divide-y divide-ink-900/[0.06] dark:divide-white/[0.07]" data-testid="activity-list">
                  {data.items.map((item) => {
                    const meta = metaFor(item.action);
                    return (
                      <li key={item.id} className="flex items-start gap-3 px-4 py-3.5 transition hover:bg-canvas/60 dark:hover:bg-white/[0.025] sm:px-5">
                        <Avatar name={item.actorName || 'System'} size={36} className="mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-[13px] font-semibold">{item.actorName || 'System'}</span>
                            <span className="text-[11px] capitalize text-ink-500 dark:text-[#9d95b8]">{item.actorRole || 'automation'}</span>
                            <Badge tone={meta.tone}>{humanize(item.action)}</Badge>
                            <span className="hidden rounded-md bg-ink-900/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-ink-500 dark:bg-white/[0.07] dark:text-[#b9b1d3] sm:inline">{item.action}</span>
                          </div>
                          <p className="mt-1 break-words text-[12.5px] leading-relaxed text-ink-700 dark:text-[#d6d0ea]">{item.summary}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink-500/80 dark:text-[#8f87aa]">
                            <span title={exactTime(item.createdAt)}>{timeAgo(item.createdAt)}</span>
                            {item.entityType && <span>Record: {item.entityType}</span>}
                            {item.actorEmail && <span className="truncate">{item.actorEmail}</span>}
                            {item.ip && <span className="font-mono">{item.ip}</span>}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            )}

            {data && data.pages > 1 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="muted">Page {data.page} of {data.pages}</span>
                <div className="flex gap-1.5">
                  <Button variant="secondary" className="h-8 px-3 text-[12px]" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} data-testid="activity-prev">Previous</Button>
                  <Button variant="secondary" className="h-8 px-3 text-[12px]" disabled={page >= data.pages || loading} onClick={() => setPage((p) => Math.min(data.pages, p + 1))} data-testid="activity-next">Next</Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-iris-500 to-[#c04bff] text-white shadow-[0_10px_18px_-10px_rgba(90,53,230,.85)]">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <h2 className="mt-3 font-display text-[14.5px] font-semibold">What gets recorded</h2>
            <ul className="muted mt-2 space-y-1.5 text-[12px] leading-relaxed">
              <li>• Sign-ins, workspace creation and team changes</li>
              <li>• Campaign, lead, audience and budget edits</li>
              <li>• Budget shifts applied from the Planner</li>
              <li>• Integration connections, tests, syncs and CSV imports</li>
              <li>• Outbox emails and weekly digests</li>
            </ul>
            <p className="mt-3 rounded-xl bg-canvas/70 p-3 text-[11px] leading-relaxed text-ink-500 dark:bg-white/[0.03] dark:text-[#8f87aa]">
              Entries are append-only, scoped to your workspace and never contain credentials, passwords or tokens.
            </p>
          </Card>
          <Card className="p-5">
            <h2 className="font-display text-[14.5px] font-semibold">Filter tips</h2>
            <p className="muted mt-1.5 text-[12px] leading-relaxed">
              Choose an action group such as <span className="font-medium">Integration</span> to see every connect, test and sync, or search for a campaign name to trace all edits to it.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['campaign', 'budget', 'integration', 'data', 'email', 'digest'].map((p) => (
                <button
                  key={p}
                  onClick={() => setAction(action === p ? '' : p)}
                  className={cx(
                    'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                    action === p ? 'border-iris-500 bg-iris-500 text-white' : 'border-ink-900/10 text-ink-600 hover:border-iris-400 hover:text-iris-700 dark:border-white/10 dark:text-[#b9b1d3]'
                  )}
                >
                  {metaFor(p).label}
                </button>
              ))}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
