import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Compass, KeyRound, Lock, Moon, Palette, Plug, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { TOUR_START_EVENT } from '../components/OnboardingTour.jsx';
import { errorMessage, http, useAppDispatch, useAuth, useFetch, useUI, setTheme, dateLong } from '../lib/app.js';
import { Avatar, Badge, Button, Card, Field, Input, Modal, PageHeader, Select, Skeleton, cx, useToast } from '../components/ui.jsx';

const TABS = [
  ['profile', 'Profile', UserRound],
  ['company', 'Company', Building2],
  ['security', 'Security', Lock],
  ['integrations', 'Integrations', Plug],
  ['appearance', 'Appearance', Palette],
];

export default function Settings() {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const { theme } = useUI();
  const toast = useToast();
  const { data, loading, refresh } = useFetch('/settings');
  const [tab, setTab] = useState('profile');
  const [profile, setProfile] = useState({ name: '', title: '', phone: '', timezone: 'UTC', avatarColor: '#6D4AFF' });
  const [company, setCompany] = useState('');
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorSetup, setTwoFactorSetup] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  useEffect(() => {
    if (data?.user) {
      setProfile({ name: data.user.name || '', title: data.user.title || '', phone: data.user.phone || '', timezone: data.user.timezone || 'UTC', avatarColor: data.user.avatarColor || '#6D4AFF' });
      setCompany(data.workspace?.company || '');
    }
  }, [data]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await http.put('/settings/profile', profile);
      toast('Profile saved.');
      refresh();
    } catch (error) { toast(errorMessage(error), 'error'); } finally { setBusy(false); }
  };

  const saveCompany = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await http.put('/settings/company', { company });
      toast('Company details saved.');
      refresh();
    } catch (error) { toast(errorMessage(error), 'error'); } finally { setBusy(false); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (password.newPassword !== password.confirm) {
      toast('New passwords do not match', 'error');
      return;
    }
    setBusy(true);
    try {
      await http.patch('/auth/password', { currentPassword: password.currentPassword, newPassword: password.newPassword });
      toast('Password changed.');
      setShowPassword(false);
      setPassword({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (error) { toast(errorMessage(error), 'error'); } finally { setBusy(false); }
  };

  const saveTheme = async (next) => {
    dispatch(setTheme(next));
    try { await http.put('/settings/preferences', { theme: next }); } catch { /* local theme still applies */ }
    toast(`Theme set to ${next}.`);
  };

  const setupTwoFactor = async () => {
    setBusy(true);
    try {
      const { data } = await http.post('/auth/2fa/setup');
      setTwoFactorSetup(data);
    } catch (error) { toast(errorMessage(error), 'error'); } finally { setBusy(false); }
  };

  const enableTwoFactor = async () => {
    setBusy(true);
    try {
      await http.post('/auth/2fa/enable', { code: twoFactorCode });
      setTwoFactorSetup(null);
      setTwoFactorCode('');
      toast('Two-factor authentication enabled.');
      refresh();
    } catch (error) { toast(errorMessage(error), 'error'); } finally { setBusy(false); }
  };

  if (loading && !data) return <div className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-72" /></div>;

  return (
    <div className="animate-fade-up">
      <PageHeader title="Settings" subtitle="Manage your profile, company, security and integrations." />

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="h-fit p-2">
          {TABS.map(([key, label, Icon]) => (
            <button key={key} onClick={() => setTab(key)} className={cx('flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium', tab === key ? 'bg-iris-500/10 text-iris-700 dark:text-iris-300' : 'text-ink-600 hover:bg-ink-900/[0.04] dark:text-[#b9b1d3] dark:hover:bg-white/[0.05]')}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </Card>

        <div className="space-y-4">
          {tab === 'profile' && (
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Your profile</h2>
              <div className="mt-4 flex items-center gap-3">
                <Avatar name={profile.name || user?.name} color={profile.avatarColor} size={52} />
                <div><p className="font-semibold">{profile.name || user?.name}</p><p className="muted text-[12px]">{user?.email}</p></div>
                <Badge tone="iris" className="ml-auto capitalize">{user?.role}</Badge>
              </div>
              <form onSubmit={saveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Full name"><Input value={profile.name} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} required /></Field>
                <Field label="Job title"><Input value={profile.title} onChange={(e) => setProfile((p) => ({ ...p, title: e.target.value }))} /></Field>
                <Field label="Phone"><Input value={profile.phone} onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} /></Field>
                <Field label="Timezone"><Select value={profile.timezone} onChange={(e) => setProfile((p) => ({ ...p, timezone: e.target.value }))}>{['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Singapore', 'Asia/Kolkata'].map((tz) => <option key={tz} value={tz}>{tz}</option>)}</Select></Field>
                <Field label="Avatar colour" hint="Hex value used for your initials avatar"><Input value={profile.avatarColor} onChange={(e) => setProfile((p) => ({ ...p, avatarColor: e.target.value }))} /></Field>
                <div className="flex items-end"><Button type="submit" loading={busy}>Save profile</Button></div>
              </form>
            </Card>
          )}

          {tab === 'company' && (
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Company</h2>
              <p className="muted mt-1 text-[11.5px]">Only owners and admins can change company details.</p>
              <form onSubmit={saveCompany} className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Company name" className="sm:col-span-2"><Input value={company} onChange={(e) => setCompany(e.target.value)} required /></Field>
                <Field label="Workspace ID"><Input value={data?.workspace?.id || ''} readOnly className="opacity-70" /></Field>
                <Field label="Team members"><Input value={data?.workspace?.teamCount ?? 0} readOnly className="opacity-70" /></Field>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  {[['Campaigns', data?.workspace?.counts?.campaigns], ['Leads', data?.workspace?.counts?.leads], ['Audiences', data?.workspace?.counts?.audiences]].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-ink-900/[0.06] px-3 py-2 dark:border-white/[0.07]"><p className="text-[10.5px] uppercase text-ink-500">{label}</p><p className="font-display text-lg font-semibold">{value ?? 0}</p></div>
                  ))}
                </div>
                <div><Button type="submit" loading={busy}>Save company</Button></div>
              </form>
            </Card>
          )}

          {tab === 'security' && (
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Security</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-ink-900/[0.06] p-3 dark:border-white/[0.07]"><p className="text-[10.5px] uppercase text-ink-500">Last sign-in</p><p className="text-[12.5px] font-semibold">{data?.security?.lastLoginAt ? dateLong(data.security.lastLoginAt) : '—'}</p></div>
                <div className="rounded-xl border border-ink-900/[0.06] p-3 dark:border-white/[0.07]"><p className="text-[10.5px] uppercase text-ink-500">Session</p><p className="text-[12.5px] font-semibold">JWT · httpOnly cookie</p></div>
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-iris-50 p-3 text-[11.5px] text-iris-800 dark:bg-iris-500/10 dark:text-iris-200"><KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Passwords are hashed with bcrypt. Reset tokens expire after 30 minutes.</div>
              <Button className="mt-4" onClick={() => setShowPassword(true)}><Lock className="h-4 w-4" /> Change password</Button>
              <div className="mt-5 grid gap-3 border-t border-ink-900/[0.06] pt-4 dark:border-white/[0.07] sm:grid-cols-2">
                <div className="rounded-xl border border-ink-900/[0.07] p-3.5 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold"><ShieldCheck className="h-4 w-4 text-ink-400" /> Two-factor authentication</p>
                    <Badge tone={data?.security?.twoFactorEnabled ? 'mint' : 'slate'}>{data?.security?.twoFactorEnabled ? 'Enabled' : 'Not enabled'}</Badge>
                  </div>
                  {twoFactorSetup ? (
                    <div className="mt-3 space-y-2">
                      <p className="muted text-[11.5px]">Add this secret to your authenticator app:</p>
                      <code className="block rounded-lg bg-ink-900/[0.04] p-2 text-[11px] dark:bg-white/[0.05]">{twoFactorSetup.secret}</code>
                      <Field label="6-digit code"><Input inputMode="numeric" maxLength={6} value={twoFactorCode} onChange={(e) => setTwoFactorCode(e.target.value)} /></Field>
                      <Button size="sm" onClick={enableTwoFactor} loading={busy}>Enable 2FA</Button>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <p className="muted text-[11.5px] leading-relaxed">Protect sign-in with a TOTP authenticator code.</p>
                      <Button className="mt-3" variant="secondary" size="sm" onClick={setupTwoFactor} loading={busy}>{data?.security?.twoFactorEnabled ? 'Reset setup' : 'Set up 2FA'}</Button>
                    </div>
                  )}
                </div>
                <div className="rounded-xl border border-ink-900/[0.07] p-3.5 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold"><KeyRound className="h-4 w-4 text-ink-400" /> Refresh-token rotation</p>
                    <Badge tone="mint">Enabled</Badge>
                  </div>
                  <p className="muted mt-1.5 text-[11.5px] leading-relaxed">
                    Sessions rotate 30-day refresh tokens using a hashed server-side record. Each refresh revokes the previous token and creates a new session.
                  </p>
                </div>
              </div>
            </Card>
          )}

          {tab === 'integrations' && (
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Integrations</h2>
              <p className="muted mt-1 text-[11.5px]">
                Google Ads and Meta Ads connections, CSV imports and the email outbox now live on the dedicated Integrations page. Seeded data is demo data and no ad platform is called until you connect one.
              </p>
              <div className="mt-3 space-y-2.5">
                {data?.integrations?.map((integration) => (
                  <div key={integration.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-900/[0.06] px-3.5 py-3 dark:border-white/[0.07]">
                    <div><p className="text-[13px] font-semibold">{integration.name}</p><p className="muted text-[11px]">{integration.description}</p></div>
                    <Badge tone={integration.connected ? 'mint' : 'slate'}>{integration.connected ? 'Environment credentials detected' : 'Not connected'}</Badge>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/app/integrations">
                  <Button><Plug className="h-4 w-4" /> Open Integrations &amp; outbox <ArrowRight className="h-4 w-4" /></Button>
                </Link>
              </div>
              <p className="muted mt-3 text-[11px]">Demo mode is {data?.demoMode ? 'on' : 'off'}. Password reset links are returned in the UI instead of emailed. Environment credentials (GOOGLE_ADS_*, META_ADS_*) only flag that variables exist; syncs use connections saved on the Integrations page.</p>
            </Card>
          )}

          {tab === 'appearance' && (
            <Card className="p-5">
              <h2 className="font-display text-[15px] font-semibold">Appearance</h2>
              <p className="muted mt-1 text-[11.5px]">Theme persists on this device and syncs to your profile.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([key, label, Icon]) => (
                  <button key={key} onClick={() => saveTheme(key)} className={cx('flex items-center gap-3 rounded-xl border p-4 text-left transition', theme === key ? 'border-iris-500 bg-iris-50 dark:bg-iris-500/10' : 'border-ink-900/[0.08] dark:border-white/[0.08]')}>
                    <span className={cx('grid h-9 w-9 place-items-center rounded-lg', key === 'light' ? 'bg-amber-400/20 text-amber-600' : 'bg-ink-800 text-iris-300')}><Icon className="h-4 w-4" /></span>
                    <div><p className="text-[13px] font-semibold">{label}</p><p className="muted text-[11px]">{key === 'light' ? 'Bright canvas, dark navigation' : 'Low-glare canvas for night work'}</p></div>
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-900/[0.06] pt-4 dark:border-white/[0.07]">
                <div>
                  <p className="text-[12.5px] font-semibold">Product tour</p>
                  <p className="muted mt-0.5 text-[11.5px]">Replay the six-step walkthrough of Planner, Integrations, outbox, activity and team roles.</p>
                </div>
                <Button variant="secondary" onClick={() => window.dispatchEvent(new Event(TOUR_START_EVENT))} data-testid="replay-tour"><Compass className="h-4 w-4" /> Replay tour</Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      <Modal open={showPassword} onClose={() => setShowPassword(false)} title="Change password" description="Use at least 8 characters. You will stay signed in on this device."
        footer={<><Button variant="ghost" onClick={() => setShowPassword(false)}>Cancel</Button><Button onClick={changePassword} loading={busy}>Update password</Button></>}>
        <form onSubmit={changePassword} className="space-y-3">
          <Field label="Current password"><Input type="password" value={password.currentPassword} onChange={(e) => setPassword((p) => ({ ...p, currentPassword: e.target.value }))} required autoComplete="current-password" /></Field>
          <Field label="New password"><Input type="password" value={password.newPassword} onChange={(e) => setPassword((p) => ({ ...p, newPassword: e.target.value }))} required autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><Input type="password" value={password.confirm} onChange={(e) => setPassword((p) => ({ ...p, confirm: e.target.value }))} required autoComplete="new-password" /></Field>
        </form>
      </Modal>
    </div>
  );
}
