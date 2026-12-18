import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, Check, FileText, Gauge, Layers, ShieldCheck, Sparkles, Target, Users, Wallet, Zap,
} from 'lucide-react';
import { useAuth } from '../lib/app.js';
import { Badge } from '../components/ui.jsx';
import Tilt from '../components/Tilt.jsx';

const TILE = (a, b, wash, shadow) => ({
  '--tile-a': a,
  '--tile-b': b,
  '--tile-wash': wash,
  '--tile-shadow': shadow,
  '--tile-edge': shadow,
});

const FEATURES = [
  { icon: Gauge, title: 'One control room', body: 'Campaign spend, revenue, ROI, CPC and CPA calculated live from the same records your team edits.', style: TILE('#8464ff', '#5a35e6', 'rgba(132,100,255,.14)', 'rgba(90,53,230,.45)') },
  { icon: Wallet, title: 'Budgets that warn you', body: 'Pacing projections and automatic alerts when a campaign crosses 80% or 100% of its allocation.', style: TILE('#ff8a76', '#f8674d', 'rgba(255,138,118,.16)', 'rgba(220,74,48,.4)') },
  { icon: Users, title: 'Leads to pipeline', body: 'Assign owners, move stages and convert deals without leaving the dashboard.', style: TILE('#4fe3c1', '#1fa8ff', 'rgba(79,227,193,.16)', 'rgba(31,168,255,.4)') },
  { icon: Sparkles, title: 'Rule-based insights', body: 'Flag high-CPA campaigns, low CTR creative and budget overruns with a concrete next action.', style: TILE('#e36bff', '#b23bff', 'rgba(227,107,255,.16)', 'rgba(178,59,255,.4)') },
  { icon: BarChart3, title: 'Channel comparison', body: 'See which of Google, Meta, LinkedIn, YouTube or email actually earns its budget.', style: TILE('#5f8bff', '#3d4de0', 'rgba(95,139,255,.16)', 'rgba(61,77,224,.4)') },
  { icon: FileText, title: 'Board-ready reports', body: 'Export PDF, Excel or CSV reports for any date range in one click.', style: TILE('#ff7ab8', '#7a5aff', 'rgba(255,122,184,.16)', 'rgba(224,68,127,.4)') },
];

const PLANS = [
  { name: 'Starter', price: 0, tag: 'For a first campaign', features: ['1 workspace', '5 campaigns', 'Core dashboard', 'CSV export'], cta: 'Start free' },
  { name: 'Growth', price: 49, tag: 'For in-house teams', features: ['Unlimited campaigns', 'Budgets and alerts', 'Smart insights', 'PDF and Excel reports', '3 team seats'], cta: 'Start free trial', featured: true },
  { name: 'Scale', price: 149, tag: 'For agencies', features: ['Everything in Growth', 'Unlimited team seats', 'Role-based permissions', 'API integration readiness', 'Priority support'], cta: 'Talk to us' },
];

export default function Landing() {
  const { user } = useAuth();
  const primaryTo = user ? '/app/dashboard' : '/register';

  return (
    <div className="min-h-screen bg-[#f7f5fc] text-ink-800">
      <header className="sticky top-0 z-40 border-b border-ink-900/[0.06] bg-[#f7f5fc]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="relative grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-iris-500 to-[#c04bff] shadow-[0_6px_16px_-6px_rgba(132,100,255,.9)]">
              <span className="h-4 w-4 rounded-full border-2 border-white/90" />
              <span className="absolute h-1.5 w-1.5 rounded-full bg-mint-400" />
            </span>
            <span className="font-display text-[17px] font-semibold">Orbit.</span>
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] font-medium text-ink-600 md:flex">
            <a href="#features" className="hover:text-ink-900">Product</a>
            <a href="#workflow" className="hover:text-ink-900">How it works</a>
            <a href="#pricing" className="hover:text-ink-900">Pricing</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-subtle hidden sm:inline-flex">Sign in</Link>
            <Link to={primaryTo} className="btn-primary">
              {user ? 'Open dashboard' : 'Start free'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
            <div className="aurora aurora-violet animate-blob-a left-[-12%] top-[-18%] h-[460px] w-[520px]" />
            <div className="aurora aurora-pink animate-blob-b right-[-10%] top-[-10%] h-[420px] w-[460px]" />
            <div className="aurora aurora-mint animate-blob-a left-[32%] top-[38%] h-[360px] w-[420px] [animation-delay:-5s]" />
            <div className="aurora aurora-amber animate-blob-b bottom-[-22%] right-[18%] h-[300px] w-[340px] [animation-delay:-9s]" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-[#f7f5fc]" />
          </div>

          <div className="orbit-stage -z-[5] opacity-70" aria-hidden="true">
            <div className="orbit-rings">
              <span className="orbit-ring"><i className="orbit-dot" /></span>
              <span className="orbit-ring"><i className="orbit-dot dot-b" /></span>
              <span className="orbit-ring" />
            </div>
          </div>

          <div className="mx-auto grid max-w-6xl gap-14 px-5 pb-24 pt-16 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:pt-24">
            <div className="animate-fade-up">
              <span className="chip bg-white/85 text-iris-700 shadow-[0_8px_20px_-12px_rgba(90,53,230,.6)] ring-1 ring-iris-500/20 backdrop-blur">
                <Zap className="h-3 w-3 text-coral-500" /> Marketing operations, without the spreadsheet
              </span>
              <h1 className="gradient-text mt-5 pb-1 font-display text-[40px] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-[56px]">
                Every campaign, budget and lead in one calm room.
              </h1>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-600">
                Orbit turns campaign metrics into decisions: what to scale, what to pause, and where the next
                dollar should go. Built for marketing teams that want the numbers to agree with each other.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to={primaryTo} className="btn-primary px-5 py-3 shadow-[0_16px_34px_-14px_rgba(109,74,255,.95)]">
                  {user ? 'Open your workspace' : 'Create a free workspace'} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="btn-ghost px-5 py-3">Explore the demo</Link>
              </div>
              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-500">
                <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-mint-600" /> Demo account seeded</span>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-mint-600" /> Isolated workspaces</span>
                <span className="inline-flex items-center gap-1.5"><Layers className="h-3.5 w-3.5 text-mint-600" /> Sample data is labelled</span>
              </p>
            </div>

            <div className="animate-fade-up [animation-delay:120ms]">
              <Tilt className="relative z-10 mx-auto w-full max-w-[520px]" max={8}>
                <div className="relative rounded-[28px] p-[1.5px] [transform-style:preserve-3d]" style={{ background: 'linear-gradient(140deg, #8464ff 0%, #e36bff 34%, #2bb8ff 68%, #5ee0b0 100%)', boxShadow: '0 40px 80px -36px rgba(90,53,230,.65)' }}>
                  <div className="depth-deep rounded-[26px] border border-ink-900/[0.06] bg-white/95 p-3 backdrop-blur">
                    <div className="rounded-[20px] bg-[#100c24] p-4 text-white [transform-style:preserve-3d]">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">Last 30 days</p>
                        <span className="chip bg-mint-400/15 text-mint-400">Live from MongoDB</span>
                      </div>
                      <div className="lift-1 mt-4 grid grid-cols-3 gap-2">
                        {[['Spend', '$27.4k', 'from-iris-500/35'], ['Revenue', '$52.8k', 'from-mint-400/30'], ['ROI', '93%', 'from-[#ff7ad9]/30']].map(([label, value, tint]) => (
                          <div key={label} className={`rounded-xl bg-gradient-to-br ${tint} to-transparent p-3 ring-1 ring-white/[0.08]`}>
                            <p className="text-[10px] text-white/55">{label}</p>
                            <p className="mt-1 font-display text-lg font-semibold">{value}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/[0.07]">
                        <svg viewBox="0 0 320 90" className="h-24 w-full" aria-label="Spend and revenue trend illustration">
                          <defs>
                            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#a287ff" stopOpacity=".65" />
                              <stop offset="100%" stopColor="#a287ff" stopOpacity="0" />
                            </linearGradient>
                            <linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#8464ff" />
                              <stop offset="55%" stopColor="#e36bff" />
                              <stop offset="100%" stopColor="#5ee0b0" />
                            </linearGradient>
                          </defs>
                          <path d="M0 74 C 30 70, 42 58, 64 62 S 104 44, 128 48 S 170 30, 196 36 S 238 14, 264 20 S 300 10, 320 8 L320 90 L0 90 Z" fill="url(#area)" />
                          <path d="M0 74 C 30 70, 42 58, 64 62 S 104 44, 128 48 S 170 30, 196 36 S 238 14, 264 20 S 300 10, 320 8" fill="none" stroke="url(#line)" strokeWidth="2.5" />
                          <path d="M0 84 C 40 82, 60 76, 90 78 S 130 66, 160 70 S 210 56, 240 60 S 290 48, 320 46" fill="none" stroke="#5ee0b0" strokeWidth="2" strokeDasharray="4 4" />
                        </svg>
                        <div className="mt-2 flex gap-4 text-[10px] text-white/50">
                          <span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-4 rounded bg-gradient-to-r from-iris-400 to-[#e36bff]" /> Revenue</span>
                          <span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-4 rounded bg-mint-400" /> Spend</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 px-2 py-3">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-iris-500 to-[#c04bff] text-white shadow-[0_8px_16px_-8px_rgba(132,100,255,.9)]"><Sparkles className="h-4 w-4" /></span>
                      <p className="text-[12px] leading-snug text-ink-600">
                        <strong className="text-ink-800">Recommendation:</strong> shift 20% of YouTube budget to Google Search — 150% ROI vs −49%.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="float-chip lift-2 -left-5 top-16 hidden sm:block" style={{ transform: 'translateZ(70px)' }}>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-iris-500">CTR</span>
                  <span className="text-[15px] font-display font-semibold">+18.4%</span>
                </div>
                <div className="float-chip -right-6 bottom-14 hidden sm:block [animation-delay:-3s]" style={{ transform: 'translateZ(86px)' }}>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2 w-2 rounded-full bg-mint-500 shadow-[0_0_10px_2px_rgba(46,203,149,.6)]" />
                    Pipeline <span className="text-ink-500">·</span> 46 leads
                  </span>
                </div>
                <div className="float-chip -right-3 top-8 hidden md:block [animation-delay:-5s]" style={{ transform: 'translateZ(58px)' }}>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-coral-500">Budget alert</span>
                  <span className="text-[13px] font-semibold">1 campaign at 82%</span>
                </div>
              </Tilt>

              <div className="mx-auto mt-5 flex max-w-[460px] items-center justify-center gap-2 text-[11px] font-medium text-ink-500">
                <span className="h-1.5 w-1.5 rounded-full bg-mint-500" /> Hover the card to tilt it in 3D
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="relative overflow-hidden border-y border-ink-900/[0.06] bg-gradient-to-b from-white via-[#fbf9ff] to-[#f1ecff] py-20">
          <div className="pointer-events-none absolute -left-24 top-16 h-80 w-80 rounded-full bg-iris-300/40 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-[#ff9ad9]/30 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute left-1/2 top-1/3 h-64 w-64 rounded-full bg-mint-400/20 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto max-w-6xl px-5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-iris-700">The product</p>
            <h2 className="mt-3 max-w-xl font-display text-[32px] font-semibold leading-tight sm:text-[40px]">
              A dashboard your numbers can actually keep up with.
            </h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <Tilt key={feature.title} max={6} glare={false} className="h-full [&>.tilt]:h-full">
                  <div className="feature-tile h-full" style={feature.style}>
                    <div className="feature-tile-inner">
                      <span className="feature-icon">
                        <feature.icon className="h-5 w-5" />
                      </span>
                      <h3 className="mt-5 font-display text-[16px] font-semibold">{feature.title}</h3>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{feature.body}</p>
                    </div>
                  </div>
                </Tilt>
              ))}
            </div>
          </div>
        </section>

        <section id="workflow" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-iris-700">How it works</p>
              <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight sm:text-[38px]">Connect the plan to the proof.</h2>
              <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-ink-600">
                Start from a seeded workspace, replace it with your own campaigns, and let the dashboard recalculate
                from real records. Nothing is mocked in the UI layer.
              </p>
              <Link to="/register" className="btn-primary mt-6">Create your workspace <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <ol className="space-y-3">
              {[
                ['Set the plan', 'Create campaigns with channel, objective, dates and budget. An allocation is created automatically.'],
                ['Track the truth', 'Daily metrics roll up into CTR, CPC, CPM, CPA, CPL, conversion rate and ROI.'],
                ['Fix what is broken', 'Budget alerts and rule-based insights point at the campaign that needs attention.'],
                ['Share the result', 'Download a PDF, Excel or CSV report for any range and hand it to stakeholders.'],
              ].map(([title, body], index) => (
                <li key={title} className="flex gap-4 rounded-2xl border border-ink-900/[0.07] bg-white p-4 transition hover:-translate-y-0.5 hover:border-iris-500/25 hover:shadow-card">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-iris-500 to-[#c04bff] font-display text-[13px] font-semibold text-white shadow-[0_8px_16px_-8px_rgba(132,100,255,.9)]">{index + 1}</span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink-600">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="pricing" className="border-t border-ink-900/[0.06] bg-white py-20">
          <div className="mx-auto max-w-6xl px-5">
            <div className="max-w-xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-iris-700">Pricing</p>
              <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight sm:text-[40px]">Simple plans, no surprise line items.</h2>
              <p className="mt-3 text-[14px] text-ink-600">Every plan starts on the demo workspace. No credit card required.</p>
            </div>
            <div className="mt-9 grid gap-5 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <div key={plan.name} className={plan.featured ? 'relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#241266] via-[#3a1aa8] to-[#6d4aff] p-6 text-white shadow-[0_36px_70px_-30px_rgba(90,53,230,.85)] ring-1 ring-white/15 lg:-translate-y-2' : 'rounded-2xl border border-ink-900/[0.08] bg-gradient-to-b from-white to-[#faf8ff] p-6 transition hover:-translate-y-1 hover:border-iris-500/25 hover:shadow-card'}>
                  {plan.featured && (<><span className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-[#2bb8ff]/35 blur-2xl" aria-hidden="true" /><span className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-[#ff7ad9]/30 blur-2xl" aria-hidden="true" /><span className="absolute right-5 top-5 chip bg-mint-400/20 text-mint-300 ring-1 ring-mint-400/40">Most popular</span></>)}
                  <p className={plan.featured ? 'text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50' : 'text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-500'}>{plan.tag}</p>
                  <h3 className="mt-2 font-display text-xl font-semibold">{plan.name}</h3>
                  <p className="mt-3 font-display text-[34px] font-semibold">
                    ${plan.price}<span className={plan.featured ? 'text-[13px] font-normal text-white/60' : 'text-[13px] font-normal text-ink-500'}>/mo</span>
                  </p>
                  <ul className={plan.featured ? 'mt-5 space-y-2.5 text-[13.5px] text-white/75' : 'mt-5 space-y-2.5 text-[13.5px] text-ink-600'}>
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className={plan.featured ? 'mt-0.5 h-4 w-4 shrink-0 text-mint-400' : 'mt-0.5 h-4 w-4 shrink-0 text-mint-600'} /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Link to={plan.price === 0 || plan.featured ? '/register' : '/login'} className={plan.featured ? 'btn mt-6 w-full bg-white text-ink-800 hover:bg-iris-50' : 'btn-ghost mt-6 w-full'}>
                    {plan.cta}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <div className="cta-aura relative overflow-hidden rounded-3xl px-6 py-14 text-center text-white shadow-[0_40px_80px_-36px_rgba(90,53,230,.9)] ring-1 ring-white/15 sm:px-12">
            <span className="ring-glow" aria-hidden="true" />
            <span className="pointer-events-none absolute -left-10 top-6 h-48 w-48 rounded-full bg-[#ff7ad9]/35 blur-3xl" aria-hidden="true" />
            <span className="pointer-events-none absolute -right-8 bottom-0 h-52 w-52 rounded-full bg-[#5ee0b0]/30 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/15 text-mint-300 shadow-[0_1px_0_rgba(255,255,255,.35)_inset,0_16px_30px_-14px_rgba(0,0,0,.6)] ring-1 ring-white/25 backdrop-blur">
                <Target className="h-7 w-7" />
              </span>
              <h2 className="mx-auto mt-5 max-w-xl font-display text-[28px] font-semibold leading-tight sm:text-[34px]">
                Spend less time reconciling. More time deciding.
              </h2>
              <p className="mx-auto mt-3 max-w-md text-[14px] text-white/70">Bring your campaigns, budgets and pipeline into one workspace.</p>
              <Link to={primaryTo} className="btn mt-7 bg-white px-5 py-3 text-ink-800 shadow-[0_18px_36px_-16px_rgba(0,0,0,.7)] hover:bg-iris-50">
                {user ? 'Open dashboard' : 'Start free'} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-900/[0.06] bg-gradient-to-b from-white to-[#f4f0ff] py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-[15px] font-semibold">Orbit Marketing Suite</p>
            <p className="mt-1 max-w-sm text-[12.5px] text-ink-500">
              A portfolio-grade MERN application. Seed data is generated locally and clearly labelled; no Google Ads or Meta Ads API is connected.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-ink-600">
            <Link to="/login" className="hover:text-ink-900">Sign in</Link>
            <Link to="/register" className="hover:text-ink-900">Create account</Link>
            <a href="#pricing" className="hover:text-ink-900">Pricing</a>
            <a href="/api/health" className="hover:text-ink-900">API status</a>
            <Badge tone="mint">Demo v1.0</Badge>
          </div>
        </div>
      </footer>
    </div>
  );
}
