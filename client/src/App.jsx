import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAppDispatch, useAuth, fetchMe } from './lib/app.js';
import { ToastProvider } from './components/ui.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Auth from './pages/Auth.jsx';

// Public entry pages are bundled eagerly; every signed-in page is split into
// its own chunk and only downloaded when the route is first visited.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Planner = lazy(() => import('./pages/Planner.jsx'));
const Integrations = lazy(() => import('./pages/Integrations.jsx'));
const Activity = lazy(() => import('./pages/Activity.jsx'));
const Campaigns = lazy(() => import('./pages/Campaigns.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Leads = lazy(() => import('./pages/Leads.jsx'));
const Budgets = lazy(() => import('./pages/Budgets.jsx'));
const Audiences = lazy(() => import('./pages/Audiences.jsx'));
const Channels = lazy(() => import('./pages/Channels.jsx'));
const Insights = lazy(() => import('./pages/Insights.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Team = lazy(() => import('./pages/Team.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

function BootScreen() {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas dark:bg-canvas-dark">
      <div className="flex flex-col items-center gap-3 text-sm text-ink-500 dark:text-[#a49dc0]">
        <Loader2 className="h-6 w-6 animate-spin text-iris-500" />
        Preparing your workspace…
      </div>
    </div>
  );
}

function Protected({ children }) {
  const auth = useAuth();
  const location = useLocation();
  // Only the first session check shows the boot screen. A pending sign-in or
  // sign-up must keep the page mounted so its error message can be shown.
  if (!auth.initialized) return <BootScreen />;
  if (!auth.user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function GuestOnly({ children }) {
  const auth = useAuth();
  if (!auth.initialized) return <BootScreen />;
  if (auth.user) return <Navigate to="/app/dashboard" replace />;
  return children;
}

export default function App() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    dispatch(fetchMe());
    const onUnauthorized = () => navigate('/login');
    window.addEventListener('orbit:unauthorized', onUnauthorized);
    return () => window.removeEventListener('orbit:unauthorized', onUnauthorized);
  }, [dispatch, navigate]);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<GuestOnly><Auth mode="login" /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><Auth mode="register" /></GuestOnly>} />
        <Route
          path="/app"
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="planner" element={<Planner />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="leads" element={<Leads />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="audiences" element={<Audiences />} />
          <Route path="channels" element={<Channels />} />
          <Route path="insights" element={<Insights />} />
          <Route path="integrations" element={<Integrations />} />
          <Route path="activity" element={<Activity />} />
          <Route path="reports" element={<Reports />} />
          <Route path="team" element={<Team />} />
          <Route path="settings" element={<Settings />} />
        </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </ErrorBoundary>
  );
}
