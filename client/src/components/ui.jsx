import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { initials } from '../lib/app.js';

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function Card({ className = '', children, ...rest }) {
  return (
    <div className={cx('surface', className)} {...rest}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-[26px] font-semibold leading-tight sm:text-[30px]">{title}</h1>
        {subtitle && <p className="muted mt-1.5 max-w-2xl text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {children}
    </div>
  );
}

const TONES = {
  mint: 'bg-mint-500/12 text-mint-600 dark:text-mint-400',
  iris: 'bg-iris-500/12 text-iris-700 dark:text-iris-300',
  amber: 'bg-amber-400/15 text-amber-700 dark:text-amber-300',
  slate: 'bg-ink-900/[0.06] text-ink-600 dark:bg-white/10 dark:text-[#b9b1d3]',
  rose: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
  blue: 'bg-blue-500/12 text-blue-600 dark:text-blue-300',
  teal: 'bg-teal-500/12 text-teal-700 dark:text-teal-300',
  orange: 'bg-orange-400/15 text-orange-700 dark:text-orange-300',
};

export function Badge({ tone = 'slate', children, className = '', dot = false }) {
  return (
    <span className={cx('chip', TONES[tone] || TONES.slate, className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Button({ variant = 'primary', loading = false, className = '', children, ...rest }) {
  const cls = variant === 'primary' ? 'btn-primary' : variant === 'ghost' ? 'btn-ghost' : variant === 'danger' ? 'btn-danger' : 'btn-subtle';
  return (
    <button type="button" className={cx(cls, className)} disabled={rest.disabled || loading} {...rest}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Avatar({ name, color = '#6D4AFF', size = 36, className = '' }) {
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white', className)}
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}, ${color}bb)`, fontSize: size * 0.36 }}
      title={name}
    >
      {initials(name)}
    </span>
  );
}

export function Progress({ value = 0, tone = 'iris', className = '' }) {
  const colors = { iris: 'bg-iris-500', mint: 'bg-mint-500', amber: 'bg-amber-400', rose: 'bg-rose-500' };
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-ink-900/[0.07] dark:bg-white/10', className)}>
      <div
        className={cx('h-full rounded-full transition-all duration-500', colors[tone] || colors.iris)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={cx('animate-pulse rounded-xl bg-ink-900/[0.06] dark:bg-white/[0.07]', className)} />;
}

export function ErrorState({ message, onRetry }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-rose-500/10 text-rose-500">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div>
        <p className="font-semibold">We couldn’t load this view</p>
        <p className="muted mt-1 text-sm">{message}</p>
      </div>
      {onRetry && (
        <Button variant="ghost" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      {Icon && (
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-iris-500/10 text-iris-600 dark:text-iris-300">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div>
        <p className="font-semibold">{title}</p>
        <p className="muted mx-auto mt-1 max-w-sm text-sm">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Modal({ open, onClose, title, description, children, footer, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-ink-900/55 backdrop-blur-[3px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'relative z-10 flex max-h-[92vh] w-full flex-col animate-scale-in overflow-hidden rounded-t-3xl bg-white shadow-lift dark:bg-[#171329] dark:ring-1 dark:ring-white/10 sm:rounded-3xl',
          width
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-900/[0.06] px-6 py-5 dark:border-white/[0.07]">
          <div>
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            {description && <p className="muted mt-1 text-[13px]">{description}</p>}
          </div>
          <button onClick={onClose} className="btn-subtle -mr-2 -mt-1 h-9 w-9 rounded-full p-0" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-ink-900/[0.06] px-6 py-4 dark:border-white/[0.07]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      {children}
      {error ? <p className="mt-1.5 text-[12px] font-medium text-rose-500">{error}</p> : hint ? <p className="muted mt-1.5 text-[12px]">{hint}</p> : null}
    </div>
  );
}

export function Input(props) {
  return <input {...props} className={cx('input', props.className)} />;
}

export function Select({ children, ...props }) {
  return (
    <select {...props} className={cx('input appearance-none pr-9', props.className)}>
      {children}
    </select>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

const ICONS = {
  success: <CheckCircle2 className="h-[18px] w-[18px] text-mint-500" />,
  error: <XCircle className="h-[18px] w-[18px] text-rose-500" />,
  info: <Info className="h-[18px] w-[18px] text-iris-400" />,
};

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const toast = useCallback((message, tone = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setItems((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((item) => item.id !== id)), 4200);
  }, []);

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto flex animate-fade-up items-start gap-3 rounded-xl bg-ink-900 px-4 py-3 text-sm text-white shadow-lift dark:bg-[#241c42] dark:ring-1 dark:ring-white/10"
          >
            {ICONS[item.tone] || ICONS.info}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))} aria-label="Dismiss">
              <X className="h-3.5 w-3.5 opacity-60" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-500 dark:text-[#a49dc0]">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}
