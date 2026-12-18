export const RANGE_OPTIONS = ['7d', '30d', '90d', 'today', 'custom'];

/**
 * Resolve a dashboard range into concrete UTC day boundaries.
 * Defaults to the last 30 days (inclusive of today).
 */
export function resolveRange(query = {}) {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  let start;
  const range = query.range || '30d';

  if (range === 'today') {
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  } else if (range === '7d') {
    start = addDays(end, -6);
    start.setUTCHours(0, 0, 0, 0);
  } else if (range === '90d') {
    start = addDays(end, -89);
    start.setUTCHours(0, 0, 0, 0);
  } else if (range === 'custom') {
    start = query.startDate ? new Date(query.startDate) : addDays(end, -29);
    start.setUTCHours(0, 0, 0, 0);
    if (Number.isNaN(start.getTime())) start = addDays(end, -29);
  } else {
    start = addDays(end, -29);
    start.setUTCHours(0, 0, 0, 0);
  }

  const dayCount = Math.max(1, Math.round((end - start) / 86400000));
  return { start, end, range, dayCount };
}

export function addDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function startOfUTCDay(date = new Date()) {
  const d = new Date(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

/** Percentage change between two periods, guarding against division by zero. */
export function changePct(current, previous) {
  const curr = Number(current) || 0;
  const prev = Number(previous) || 0;
  if (prev === 0) return curr === 0 ? 0 : 100;
  return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
}

export function previousPeriod({ start, end }) {
  const span = end - start;
  return { start: new Date(start.getTime() - span), end: new Date(start.getTime() - 1) };
}
