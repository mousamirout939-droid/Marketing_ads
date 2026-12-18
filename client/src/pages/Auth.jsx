import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, User, Building2 } from 'lucide-react';
import { errorMessage, http, useAppDispatch, loginUser, registerUser } from '../lib/app.js';
import { Field, Input, useToast } from '../components/ui.jsx';

export default function Auth({ mode = 'login' }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    email: mode === 'login' ? 'demo@orbit.io' : '',
    password: mode === 'login' ? 'Demo1234!' : '',
    company: '',
    confirm: '',
    twoFactorCode: '',
  });
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetLink, setResetLink] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);

  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setErrors({});
    setBanner('');
    if (mode === 'register' && form.password !== form.confirm) {
      setErrors({ confirm: 'Passwords do not match' });
      return;
    }
    setBusy(true);
    const action = mode === 'login' ? loginUser : registerUser;
    const payload = mode === 'login'
      ? { email: form.email, password: form.password, ...(form.twoFactorCode ? { twoFactorCode: form.twoFactorCode } : {}) }
      : { name: form.name, email: form.email, password: form.password, company: form.company || undefined };
    const result = await dispatch(action(payload));
    setBusy(false);
    if (result.error) {
      const failure = result.payload && typeof result.payload === 'object' ? result.payload : { message: result.payload };
      setBanner(failure.message || result.error.message || 'Something went wrong. Please try again.');
      if (failure.code === 'TWO_FACTOR_REQUIRED') setTwoFactorRequired(true);
      if (failure.fields && Object.keys(failure.fields).length) setErrors(failure.fields);
      return;
    }
    toast(mode === 'login' ? 'Welcome back to Orbit.' : 'Workspace created. Your sample data is ready.');
    window.location.assign('/app/dashboard');
  };

  const sendReset = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await http.post('/auth/forgot-password', { email: forgotEmail });
      if (data.resetToken) {
        setResetLink(`${window.location.origin}/login?reset=${data.resetToken}`);
        setOtpMode(true);
        toast('Demo mode: reset link created below.');
      } else {
        toast(data.message, 'info');
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const completeReset = async () => {
    const token = resetLink.split('reset=')[1];
    const password = window.prompt('Choose a new password (at least 8 characters)');
    if (!password) return;
    setBusy(true);
    try {
      await http.post(`/auth/reset-password/${token}`, { password });
      toast('Password updated. You can sign in now.');
      setOtpMode(false);
      setForgotOpen(false);
      setResetLink('');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1.05fr_.95fr] dark:bg-canvas-dark">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#12102a] p-10 text-white lg:flex">
        <div className="grid-aura absolute inset-0 opacity-80" />
        <Link to="/" className="relative flex items-center gap-2.5 text-[15px] font-semibold">
          <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-white/[0.08]">
            <span className="h-4 w-4 rounded-full border-2 border-iris-400" />
            <span className="absolute h-1.5 w-1.5 rounded-full bg-mint-400" />
          </span>
          Orbit.
        </Link>
        <div className="relative max-w-md">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-mint-400">Marketing control room</p>
          <p className="mt-4 font-display text-[34px] font-semibold leading-[1.1]">
            “We stopped arguing about numbers and started acting on them.”
          </p>
          <p className="mt-4 text-[13.5px] leading-relaxed text-white/55">
            Campaigns, budgets, pipeline and reports share one source of truth. The demo workspace ships with
            realistic records so every chart has something to say.
          </p>
          <div className="mt-8 flex gap-6">
            {[['8', 'campaigns seeded'], ['46', 'leads in pipeline'], ['3', 'report formats']].map(([value, label]) => (
              <div key={label}>
                <p className="font-display text-2xl font-semibold">{value}</p>
                <p className="text-[11px] text-white/40">{label}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-[11px] text-white/30">Demo metrics are generated locally. No external ad API is connected.</p>
      </div>

      <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[400px]">
          <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-800 dark:text-[#9d95b8]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to site
          </Link>
          <h1 className="font-display text-[28px] font-semibold tracking-tight">
            {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
          </h1>
          <p className="muted mt-1.5 text-[13.5px]">
            {mode === 'login'
              ? 'Sign in to review campaigns, budgets and pipeline.'
              : 'Start with a fully seeded demo workspace. Replace the sample data whenever you like.'}
          </p>

          {mode === 'login' && (
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-iris-500/20 bg-iris-50/70 px-3.5 py-2.5 text-[12px] text-iris-800 dark:bg-iris-500/10 dark:text-iris-200">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Demo login is pre-filled: <strong>demo@orbit.io</strong> / <strong>Demo1234!</strong></span>
            </div>
          )}

          {banner && (
            <div role="alert" className="mt-5 rounded-xl border border-rose-500/25 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              {banner}
            </div>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            {mode === 'register' && (
              <>
                <Field label="Full name" error={errors.name}>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
                    <Input value={form.name} onChange={update('name')} placeholder="Alex Morgan" className="pl-9" autoComplete="name" required />
                  </div>
                </Field>
                <Field label="Company" error={errors.company}>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
                    <Input value={form.company} onChange={update('company')} placeholder="Northstar Labs" className="pl-9" />
                  </div>
                </Field>
              </>
            )}
            <Field label="Work email" error={errors.email}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
                <Input type="email" value={form.email} onChange={update('email')} placeholder="you@company.com" className="pl-9" autoComplete="email" required />
              </div>
            </Field>
            <Field label="Password" error={errors.password} hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-500/50" />
                <Input
                  type={visible ? 'text' : 'password'}
                  value={form.password}
                  onChange={update('password')}
                  placeholder="••••••••"
                  className="pl-9 pr-10"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
                <button type="button" className="absolute right-2 top-2.5 rounded-md p-1 text-ink-500/60 hover:text-ink-800" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'}>
                  {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            {mode === 'register' && (
              <Field label="Confirm password" error={errors.confirm}>
                <Input type="password" value={form.confirm} onChange={update('confirm')} placeholder="Repeat your password" autoComplete="new-password" required />
              </Field>
            )}
            {mode === 'login' && twoFactorRequired && (
              <Field label="Authenticator code">
                <Input inputMode="numeric" pattern="[0-9]*" maxLength={6} value={form.twoFactorCode} onChange={update('twoFactorCode')} placeholder="123456" autoComplete="one-time-code" required />
              </Field>
            )}

            {mode === 'login' && (
              <div className="flex justify-end">
                <button type="button" className="text-[12.5px] font-semibold text-iris-700 hover:underline dark:text-iris-300" onClick={() => setForgotOpen(true)}>
                  Forgot password?
                </button>
              </div>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {mode === 'login' ? 'Sign in' : 'Create workspace'}
              {!busy && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="muted mt-6 text-center text-[12.5px]">
            {mode === 'login' ? (
              <>New to Orbit? <Link to="/register" className="font-semibold text-iris-700 hover:underline dark:text-iris-300">Create an account</Link></>
            ) : (
              <>Already have an account? <Link to="/login" className="font-semibold text-iris-700 hover:underline dark:text-iris-300">Sign in</Link></>
            )}
          </p>
          <p className="mt-6 text-center text-[11px] leading-relaxed text-ink-500/70 dark:text-[#7c7496]">
            Secured with JWT cookies and bcrypt hashing. Every workspace is isolated at the database query level.
          </p>
        </div>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-5">
          <div className="absolute inset-0 bg-ink-900/55 backdrop-blur-sm" onClick={() => setForgotOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-lift dark:bg-[#1d1733] dark:ring-1 dark:ring-white/10">
            <h2 className="font-display text-lg font-semibold">Reset your password</h2>
            <p className="muted mt-1 text-[12.5px]">Enter the email on your account. In demo mode a reset link is generated instead of emailed.</p>
            {otpMode ? (
              <div className="mt-4 space-y-3">
                <p className="text-[12px] leading-relaxed text-ink-600 dark:text-[#b9b1d3]">Open the link below to set a new password. It expires in 30 minutes.</p>
                <code className="block overflow-x-auto rounded-lg bg-iris-50 p-2 text-[10.5px] text-iris-800 dark:bg-white/[0.06] dark:text-iris-200">{resetLink}</code>
                <button className="btn-primary w-full" onClick={completeReset}>Open reset link</button>
              </div>
            ) : (
              <form className="mt-4 space-y-3" onSubmit={sendReset}>
                <Input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="you@company.com" required />
                <button className="btn-primary w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Send reset instructions</button>
              </form>
            )}
            <button className="btn-subtle mt-2 w-full" onClick={() => setForgotOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
