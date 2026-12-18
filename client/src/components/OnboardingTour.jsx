import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  History,
  LayoutDashboard,
  LineChart,
  Mail,
  Plug,
  Sparkles,
  UsersRound,
  X,
} from 'lucide-react';
import { Button, cx } from './ui.jsx';

export const TOUR_DONE_KEY = 'orbit-tour-done';
export const TOUR_START_EVENT = 'orbit:start-tour';

const STEPS = [
  {
    icon: LayoutDashboard,
    eyebrow: 'Step 1 · Command centre',
    title: 'Welcome to Orbit',
    body: 'Your dashboard rolls every campaign, channel and lead into one view. KPIs such as ROAS, ROI and CPL are derived at read time, so the numbers always match the underlying metrics.',
    points: ['Switch the date range in the top-right of the dashboard', 'Every chart follows the same range and filters', 'Toggle light or dark mode from the moon icon'],
  },
  {
    icon: LineChart,
    eyebrow: 'Step 2 · Plan ahead',
    title: 'Forecast and test budget moves',
    body: 'The Planner projects revenue, spend and leads for the next 14–90 days from recent daily history. Use the budget-shift simulator to move money between channels and see the modelled impact before anything changes.',
    points: ['Forecast shows an 80% confidence band around projected revenue', 'Applying a shift updates real campaign budgets proportionally', 'Every applied shift is written to the activity log'],
    to: '/app/planner',
    cta: 'Open Planner',
  },
  {
    icon: Plug,
    eyebrow: 'Step 3 · Bring your data',
    title: 'Connect platforms or import CSV',
    body: 'Add Google Ads or Meta Ads connections in live or sandbox mode, or upload a CSV of daily campaign metrics. Sandbox syncs create synthetic rows clearly labelled as demo — they never call the ad platforms.',
    points: ['Live credentials are encrypted at rest and only shown masked', 'CSV rows are validated line by line before saving', 'Each metric row keeps its source: demo, manual or live API'],
    to: '/app/integrations',
    cta: 'Open Integrations',
  },
  {
    icon: Mail,
    eyebrow: 'Step 4 · Stay in the loop',
    title: 'Alerts and digests in one outbox',
    body: 'When a campaign crosses its budget alert threshold, Orbit notifies you in-app and queues an email. Owners and admins also get a weekly digest every Monday. Everything is visible in the email outbox.',
    points: ['Outbox shows queued, sent and failed messages with full previews', 'Without SMTP configured, mail is rendered to the server log', 'Set SMTP_HOST, SMTP_USER and SMTP_PASS to send real email'],
    to: '/app/integrations',
    cta: 'Open the outbox',
  },
  {
    icon: History,
    eyebrow: 'Step 5 · Audit trail',
    title: 'See who changed what',
    body: 'The activity log records sign-ins, campaign edits, budget shifts, syncs, imports and outbox emails with the person, time and a plain-language summary. It is scoped to your workspace and never stores secrets.',
    points: ['Filter by action group, record type or free-text search', 'Handy when a budget or metric changes unexpectedly'],
    to: '/app/activity',
    cta: 'Open Activity log',
  },
  {
    icon: UsersRound,
    eyebrow: 'Step 6 · Work as a team',
    title: 'Roles, reports and settings',
    body: 'Invite teammates as admins, managers or viewers. Export any report as PDF, CSV or Excel. You can replay this tour any time from the account menu.',
    points: ['Viewers can explore everything but cannot change data', 'Managers can edit campaigns, budgets and apply shifts', 'Owners and admins manage integrations, team and settings'],
    to: '/app/team',
    cta: 'Open Team',
  },
];

export default function OnboardingTour({ open, onClose, onNavigate }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
      if (event.key === 'ArrowRight') setStep((s) => Math.min(STEPS.length - 1, s + 1));
      if (event.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const current = STEPS[step];
  const Icon = current.icon;
  const last = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6" data-testid="onboarding-tour">
      <div className="absolute inset-0 animate-fade-in bg-ink-900/60 backdrop-blur-[3px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Product tour"
        className="relative z-10 flex max-h-[94vh] w-full max-w-xl animate-scale-in flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift dark:bg-[#171329] dark:ring-1 dark:ring-white/10 sm:rounded-3xl"
      >
        <div className="relative overflow-hidden bg-[#12102a] px-6 pb-7 pt-6 text-white">
          <span className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-iris-500/40 blur-3xl" aria-hidden="true" />
          <span className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-mint-400/20 blur-3xl" aria-hidden="true" />
          <span className="pointer-events-none absolute right-10 top-8 h-20 w-20 rounded-full border border-white/15" aria-hidden="true" />
          <span className="pointer-events-none absolute right-[74px] top-[54px] h-2 w-2 rounded-full bg-mint-400" aria-hidden="true" />

          <div className="relative flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mint-300 ring-1 ring-white/10">
              <Sparkles className="h-3 w-3" /> {current.eyebrow}
            </span>
            <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="Close tour">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-5 flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-iris-400 to-[#c04bff] text-white shadow-[0_14px_26px_-12px_rgba(122,90,255,.95)]">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-[22px] font-semibold leading-tight tracking-tight">{current.title}</h2>
              <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-white/70">{current.body}</p>
            </div>
          </div>

          <div className="relative mt-5 flex items-center gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                onClick={() => setStep(i)}
                className={cx('h-1.5 rounded-full transition-all', i === step ? 'w-7 bg-mint-400' : i < step ? 'w-3 bg-white/50' : 'w-3 bg-white/20')}
                aria-label={`Go to step ${i + 1}`}
              />
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <ul className="space-y-2.5">
            {current.points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-ink-700 dark:text-[#d6d0ea]">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-mint-500/15 text-mint-600 dark:text-mint-400">
                  <Check className="h-3 w-3" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-900/[0.06] px-6 py-4 dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} data-testid="tour-skip">Skip tour</Button>
            {current.to && (
              <Button variant="ghost" className="text-iris-700 dark:text-iris-300" onClick={() => onNavigate?.(current.to)} data-testid="tour-open">
                {current.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="mr-1 text-[11.5px] tabular-nums text-ink-500 dark:text-[#9d95b8]">{step + 1} / {STEPS.length}</span>
            {step > 0 && (
              <Button variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))} data-testid="tour-back">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            )}
            {last ? (
              <Button onClick={onClose} data-testid="tour-finish"><Check className="h-4 w-4" /> Finish</Button>
            ) : (
              <Button onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} data-testid="tour-next">
                Next <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
