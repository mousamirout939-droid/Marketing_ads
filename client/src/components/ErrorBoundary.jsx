import React from 'react';

/**
 * Catches render errors so a single broken view never leaves a blank white screen.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[orbit] render error', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-5 dark:bg-canvas-dark">
        <div className="w-full max-w-md rounded-2xl border border-ink-900/10 bg-white p-6 text-center shadow-card dark:border-white/10 dark:bg-white/[0.04]">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-rose-500/10 text-rose-500 text-xl font-bold">!</div>
          <h1 className="mt-3 font-display text-lg font-semibold">This screen hit an error</h1>
          <p className="muted mt-1 text-sm">The rest of the app is fine. Reload to continue.</p>
          <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-ink-900/[0.04] p-2 text-left text-[11px] text-ink-600 dark:bg-white/[0.06] dark:text-[#b9b1d3]">
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <div className="mt-4 flex justify-center gap-2">
            <button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
            <a className="btn-ghost" href="/app/dashboard">Go to dashboard</a>
          </div>
        </div>
      </div>
    );
  }
}
