import { Suspense, useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronDown,
  Command,
  Compass,
  CreditCard,
  FileText,
  History,
  LayoutDashboard,
  LineChart,
  Loader2,
  LifeBuoy,
  LogOut,
  Menu,
  Megaphone,
  Moon,
  Plug,
  Radar,
  Settings,
  Sparkles,
  Sun,
  Target,
  Users,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { useAppDispatch, useAuth, useUI, logoutUser, setTheme, toggleSidebar, closeSidebar, http, timeAgo } from '../lib/app.js';
import { Avatar, Badge, Button, Modal, cx } from './ui.jsx';
import OnboardingTour, { TOUR_DONE_KEY, TOUR_START_EVENT } from './OnboardingTour.jsx';

const NAV = [
  { section: 'Command', items: [
    { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/app/planner', label: 'Planner & forecast', icon: LineChart },
    { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/app/insights', label: 'Smart insights', icon: Sparkles },
  ] },
  { section: 'Campaigns', items: [
    { to: '/app/campaigns', label: 'Campaigns', icon: Megaphone },
    { to: '/app/channels', label: 'Channels', icon: Radar },
    { to: '/app/audiences', label: 'Audiences', icon: Target },
    { to: '/app/budgets', label: 'Budgets', icon: Wallet },
    { to: '/app/leads', label: 'Leads', icon: Users },
  ] },
  { section: 'Workspace', items: [
    { to: '/app/reports', label: 'Reports', icon: FileText },
    { to: '/app/integrations', label: 'Integrations', icon: Plug },
    { to: '/app/activity', label: 'Activity log', icon: History },
    { to: '/app/team', label: 'Team', icon: UsersRound },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ] },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-white/[0.06] ring-1 ring-white/15">
        <span className="absolute h-4.5 w-4.5 rounded-full border-[2.5px] border-iris-400" style={{ height: 18, width: 18 }} />
        <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
      </span>
      <span className="font-display text-[17px] font-semibold tracking-tight text-white">
        Orbit<span className="text-mint-400">.</span>
      </span>
    </div>
  );
}

function Sidebar() {
  const { sidebarOpen } = useUI();
  const dispatch = useAppDispatch();
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    dispatch(closeSidebar());
  }, [location.pathname, dispatch]);

  return (
    <>
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-ink-900/50 backdrop-blur-sm lg:hidden" onClick={() => dispatch(closeSidebar())} />}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-[#12102a] px-3.5 py-5 transition-transform duration-300 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between px-2">
          <Logo />
          <button className="text-white/50 lg:hidden" onClick={() => dispatch(closeSidebar())} aria-label="Close navigation">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-white/[0.04] px-3 py-2.5 ring-1 ring-white/[0.07]">
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-mint-400/15 text-mint-400">
              <Command className="h-3.5 w-3.5" />
            </span>
            <p className="truncate text-[12.5px] font-semibold text-white">{user?.company || 'Workspace'}</p>
          </div>
          <p className="mt-1 pl-8 text-[11px] text-white/40">{user?.role === 'owner' ? 'Owner plan · Pro' : `${user?.role} access`}</p>
        </div>

        <nav className="mt-4 flex-1 space-y-3.5 overflow-y-auto pb-3">
          {NAV.map((group) => (
            <div key={group.section}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/30">{group.section}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink key={item.to} to={item.to} className="nav-link" onClick={() => dispatch(closeSidebar())}>
                    <item.icon className="h-[17px] w-[17px] opacity-80" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Full note only where the viewport is tall enough to keep every nav item visible; the footer repeats the demo notice on shorter screens. */}
        <div className="hidden rounded-xl bg-gradient-to-br from-iris-600/25 to-iris-900/10 p-3.5 ring-1 ring-white/[0.08] [@media(min-height:920px)]:block">
          <p className="text-[12px] font-semibold text-white">Demo workspace</p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/50">
            Seeded metrics are sample records in MongoDB. Sandbox syncs and CSV imports are labelled by source; live platform data appears only after you connect a provider.
          </p>
          <NavLink to="/app/integrations" className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-mint-400 hover:underline">
            <LifeBuoy className="h-3 w-3" /> Data sources &amp; integrations
          </NavLink>
        </div>
      </aside>
    </>
  );
}

function NotificationsPanel({ open, onClose }) {
  const [state, setState] = useState({ items: [], unread: 0, loading: true });

  const load = async () => {
    try {
      const { data } = await http.get('/notifications?limit=12');
      setState({ items: data.items, unread: data.unread, loading: false });
    } catch {
      setState({ items: [], unread: 0, loading: false });
    }
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const markAll = async () => {
    await http.patch('/notifications/read-all');
    load();
  };

  return (
    <Modal open={open} onClose={onClose} title="Notifications" description={`${state.unread} unread update${state.unread === 1 ? '' : 's'}`} width="max-w-md">
      <div className="space-y-2">
        {state.loading && <p className="muted text-sm">Loading…</p>}
        {!state.loading && !state.items.length && <p className="muted text-sm">You’re all caught up.</p>}
        {state.items.map((item) => (
          <div key={item._id} className={cx('rounded-xl border p-3', item.isRead ? 'border-ink-900/[0.06] dark:border-white/[0.07]' : 'border-iris-500/25 bg-iris-50/60 dark:bg-iris-500/10')}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13px] font-semibold leading-snug">{item.title}</p>
              <Badge tone={item.severity === 'critical' ? 'rose' : item.severity === 'warning' ? 'amber' : item.severity === 'success' ? 'mint' : 'iris'}>
                {item.type.replace('_', ' ')}
              </Badge>
            </div>
            <p className="muted mt-1 text-[12.5px] leading-relaxed">{item.message}</p>
            <p className="mt-1.5 text-[11px] text-ink-500/70 dark:text-[#8b83a6]">{timeAgo(item.createdAt)}</p>
          </div>
        ))}
      </div>
      {state.items.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Button variant="ghost" onClick={markAll}>Mark all as read</Button>
        </div>
      )}
    </Modal>
  );
}

function Topbar({ onTour }) {
  const dispatch = useAppDispatch();
  const { user } = useAuth();
  const { theme } = useUI();
  const navigate = useNavigate();
  const location = useLocation();
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    http.get('/notifications?limit=1').then(({ data }) => setUnread(data.unread)).catch(() => {});
  }, [location.pathname]);

  const signOut = async () => {
    await dispatch(logoutUser());
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-900/[0.06] bg-canvas/85 px-4 backdrop-blur-xl dark:border-white/[0.07] dark:bg-canvas-dark/85 sm:px-6">
      <button className="btn-subtle h-9 w-9 p-0 lg:hidden" onClick={() => dispatch(toggleSidebar())} aria-label="Open navigation">
        <Menu className="h-5 w-5" />
      </button>
      <div className="hidden items-center gap-2 text-[12px] sm:flex">
        <span className="muted">Workspace</span>
        <span className="text-ink-300 dark:text-white/20">/</span>
        <span className="font-medium capitalize">{location.pathname.split('/').pop() || 'dashboard'}</span>
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <NavLink to="/app/insights" className="hidden items-center gap-1.5 rounded-full bg-mint-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-mint-600 hover:bg-mint-500/15 dark:text-mint-400 sm:flex">
          <Sparkles className="h-3.5 w-3.5" /> Smart insights
        </NavLink>
        <button
          className="btn-subtle relative h-9 w-9 rounded-full p-0"
          onClick={() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark'))}
          aria-label="Toggle colour theme"
        >
          {theme === 'dark' ? <Sun className="h-[17px] w-[17px]" /> : <Moon className="h-[17px] w-[17px]" />}
        </button>
        <button className="btn-subtle relative h-9 w-9 rounded-full p-0" onClick={() => setPanel(true)} aria-label="Open notifications">
          <Bell className="h-[17px] w-[17px]" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-coral-500 px-1 text-[9px] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
        <div className="relative ml-1">
          <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-ink-900/[0.04] dark:hover:bg-white/[0.06]" onClick={() => setMenu((v) => !v)} data-testid="account-menu" aria-label="Account menu">
            <Avatar name={user?.name} color={user?.avatarColor} size={32} />
            <span className="hidden text-left sm:block">
              <span className="block text-[12.5px] font-semibold leading-tight">{user?.name}</span>
              <span className="block text-[10.5px] capitalize text-ink-500 dark:text-[#9d95b8]">{user?.role}</span>
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 opacity-50 sm:block" />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="absolute right-0 z-20 mt-2 w-56 animate-scale-in rounded-xl border border-ink-900/[0.07] bg-white p-1.5 shadow-lift dark:border-white/10 dark:bg-[#1d1733]">
                <div className="px-2.5 py-2">
                  <p className="text-[13px] font-semibold">{user?.company}</p>
                  <p className="truncate text-[11.5px] text-ink-500 dark:text-[#9d95b8]">{user?.email}</p>
                </div>
                <NavLink to="/app/settings" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-iris-50 dark:hover:bg-white/[0.06]" onClick={() => setMenu(false)}>
                  <Settings className="h-4 w-4 opacity-70" /> Account settings
                </NavLink>
                <NavLink to="/app/budgets" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-iris-50 dark:hover:bg-white/[0.06]" onClick={() => setMenu(false)}>
                  <CreditCard className="h-4 w-4 opacity-70" /> Budgets
                </NavLink>
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-iris-50 dark:hover:bg-white/[0.06]"
                  onClick={() => { setMenu(false); onTour?.(); }}
                  data-testid="menu-tour"
                >
                  <Compass className="h-4 w-4 opacity-70" /> Product tour
                </button>
                <button className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" onClick={signOut}>
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <NotificationsPanel open={panel} onClose={() => setPanel(false)} />
    </header>
  );
}

function RouteLoader() {
  return (
    <div className="flex min-h-[52vh] flex-col items-center justify-center gap-3 text-[13px] text-ink-500 dark:text-[#a49dc0]" data-testid="route-loader">
      <Loader2 className="h-5 w-5 animate-spin text-iris-500" />
      Loading…
    </div>
  );
}

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [tourOpen, setTourOpen] = useState(false);

  const closeTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_DONE_KEY, '1');
    } catch {
      /* storage can be blocked in private windows — the tour simply reappears next visit */
    }
  }, []);

  // First visit: show the tour once the dashboard has painted. Only on the
  // dashboard — if the user has already navigated elsewhere we never interrupt them.
  const onDashboard = location.pathname === '/app/dashboard' || location.pathname === '/app';
  useEffect(() => {
    if (!onDashboard) return undefined;
    let done = '1';
    try {
      done = window.localStorage.getItem(TOUR_DONE_KEY) || '';
    } catch {
      done = '1';
    }
    if (done === '1') return undefined;
    const timer = setTimeout(() => setTourOpen(true), 650);
    return () => clearTimeout(timer);
  }, [onDashboard]);

  // Settings (or any page) can replay the tour by dispatching a window event.
  useEffect(() => {
    const replay = () => setTourOpen(true);
    window.addEventListener(TOUR_START_EVENT, replay);
    return () => window.removeEventListener(TOUR_START_EVENT, replay);
  }, []);

  // Close the tour if the route changes underneath it (e.g. browser back).
  useEffect(() => {
    setTourOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-canvas dark:bg-canvas-dark">
      <Sidebar />
      <div className="lg:pl-[264px]">
        <Topbar onTour={() => setTourOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<RouteLoader />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 pb-8 text-[11px] text-ink-500/70 dark:text-[#8b83a6] sm:px-6 lg:px-8">
          <span>Orbit Marketing Suite · seeded demo data · integrations sync only when you connect them</span>
          <span>Built with React, Express and MongoDB</span>
        </footer>
      </div>
      <OnboardingTour
        open={tourOpen}
        onClose={closeTour}
        onNavigate={(to) => {
          closeTour();
          navigate(to);
        }}
      />
    </div>
  );
}
