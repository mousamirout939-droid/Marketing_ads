import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Lead } from '../models/Lead.js';
import { getTotals, getChannelBreakdown } from './analyticsService.js';
import { hydrateBudgets } from './budgetService.js';
import { queueEmail, workspaceRecipients, wrapEmailHtml } from './emailService.js';
import { addDays, changePct, dayKey, startOfUTCDay } from '../utils/dates.js';
import { round } from '../utils/metrics.js';

/** ISO week key used to dedupe weekly digests, e.g. 2026-W51. */
export function isoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Next Monday 08:00 UTC after `now` — when the weekly digest job queues mail. */
export function nextDigestAt(now = new Date()) {
  const next = startOfUTCDay(now);
  const daysUntilMonday = ((8 - next.getUTCDay()) % 7) || 7;
  next.setUTCDate(next.getUTCDate() + daysUntilMonday);
  next.setUTCHours(8, 0, 0, 0);
  return next;
}

const fmtMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/** Aggregate the previous seven complete days into a digest payload. */
export async function buildDigestData(workspaceId, now = new Date()) {
  const end = new Date(startOfUTCDay(now).getTime() - 1); // end of yesterday
  const start = addDays(startOfUTCDay(end), -6);
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = addDays(startOfUTCDay(prevEnd), -6);

  const [current, previous, channels, budgets, newLeads, openLeads, user] = await Promise.all([
    getTotals(workspaceId, start, end),
    getTotals(workspaceId, prevStart, prevEnd),
    getChannelBreakdown(workspaceId, start, end),
    hydrateBudgets(workspaceId),
    Lead.countDocuments({ workspace: workspaceId, createdAt: { $gte: start, $lte: end } }),
    Lead.countDocuments({ workspace: workspaceId, status: { $in: ['new', 'contacted', 'qualified', 'proposal', 'negotiation'] } }),
    User.findOne({ workspace: workspaceId, role: 'owner' }).select('company').lean(),
  ]);

  const active = channels.filter((c) => c.spend > 0);
  const best = [...active].sort((a, b) => b.roi - a.roi)[0] || null;
  const worst = [...active].sort((a, b) => a.roi - b.roi)[0] || null;
  const atRisk = budgets.filter((b) => b.status !== 'healthy');

  return {
    company: user?.company || 'Your workspace',
    period: { start: dayKey(start), end: dayKey(end), label: `${dayKey(start)} → ${dayKey(end)}` },
    current,
    previous,
    delta: {
      revenue: changePct(current.revenue, previous.revenue),
      spend: changePct(current.spend, previous.spend),
      roi: changePct(current.roi, previous.roi),
      leads: changePct(current.leads, previous.leads),
    },
    best: best ? { label: best.label, roi: best.roi, revenue: best.revenue, spend: best.spend } : null,
    worst: worst ? { label: worst.label, roi: worst.roi, revenue: worst.revenue, spend: worst.spend } : null,
    budgets: {
      total: budgets.length,
      atRisk: atRisk.length,
      items: atRisk.map((b) => ({ campaign: b.campaign?.name || 'Campaign', utilization: b.utilization, status: b.status, amount: b.amount, spent: b.spent })),
    },
    leads: { new: newLeads, open: openLeads },
  };
}

/** Compose the weekly digest email text + HTML for one recipient. */
export function renderWeeklyDigest(data, recipient) {
  const { current, previous, delta, period } = data;
  const change = (value) => `${value > 0 ? '+' : ''}${value}%`;
  const subject = `Orbit weekly digest — ${period.label}: revenue ${fmtMoney(current.revenue)} (${change(delta.revenue)})`;
  const lines = [
    `${data.company} · ${period.label}`,
    '',
    `Revenue: ${fmtMoney(current.revenue)} (${change(delta.revenue)} vs previous week)`,
    `Spend: ${fmtMoney(current.spend)} (${change(delta.spend)}) · ROI ${current.roi}% (${change(delta.roi)})`,
    `Leads: ${current.leads} (${change(delta.leads)}) · New leads in period: ${data.leads.new} · Open pipeline: ${data.leads.open}`,
    data.best ? `Best channel: ${data.best.label} with ROI ${data.best.roi}% on ${fmtMoney(data.best.spend)} spend` : 'No channel spend in this period yet.',
    data.worst && data.best && data.worst.label !== data.best.label ? `Weakest channel: ${data.worst.label} with ROI ${data.worst.roi}%` : null,
    data.budgets.atRisk
      ? `Budgets needing attention (${data.budgets.atRisk}): ${data.budgets.items.map((b) => `${b.campaign} at ${b.utilization}%`).join('; ')}`
      : `All ${data.budgets.total} tracked budgets are within their thresholds.`,
    '',
    'Open the planner to forecast next month or simulate a budget shift.',
  ].filter(Boolean);

  const paragraphs = [
    `<strong>Revenue:</strong> ${fmtMoney(current.revenue)} (${change(delta.revenue)} vs previous week) · <strong>Spend:</strong> ${fmtMoney(current.spend)} (${change(delta.spend)})`,
    `<strong>ROI:</strong> ${current.roi}% (${change(delta.roi)}) · <strong>Leads:</strong> ${current.leads} (${change(delta.leads)}) · open pipeline ${data.leads.open}`,
    data.best
      ? `<strong>Best channel:</strong> ${data.best.label} — ROI ${data.best.roi}% on ${fmtMoney(data.best.spend)} spend${data.worst && data.worst.label !== data.best.label ? `. <strong>Weakest:</strong> ${data.worst.label} at ${data.worst.roi}%` : ''}.`
      : 'No channel spend recorded in this period yet.',
    data.budgets.atRisk
      ? `<strong>Budgets needing attention (${data.budgets.atRisk}):</strong> ${data.budgets.items.map((b) => `${b.campaign} at ${b.utilization}%`).join('; ')}.`
      : `All ${data.budgets.total} tracked budgets are within their thresholds.`,
  ];

  return {
    subject,
    text: `${lines.join('\n')}\n\n— Orbit Marketing Suite`,
    html: wrapEmailHtml(
      `Weekly digest · ${period.label}`,
      [`Hello ${recipient.name || 'there'},`, ...paragraphs],
      { label: 'Open Orbit', url: `${env.appUrl.replace(/\/$/, '')}/app/dashboard` }
    ),
  };
}

/**
 * Queue the weekly digest for every active owner/admin in a workspace.
 * Safe to call repeatedly: one message per recipient per ISO week.
 */
export async function queueWeeklyDigest(workspaceId, { now = new Date() } = {}) {
  const recipients = await workspaceRecipients(workspaceId);
  if (!recipients.length) return { queued: 0, deduped: 0, emails: [] };
  const data = await buildDigestData(workspaceId, now);
  const week = isoWeekKey(now);
  const emails = [];
  let queued = 0;
  let deduped = 0;
  for (const recipient of recipients) {
    const content = renderWeeklyDigest(data, recipient);
    const result = await queueEmail({
      workspace: workspaceId,
      to: recipient.email,
      type: 'weekly_digest',
      dedupeKey: `digest:${workspaceId}:${week}:${recipient._id}`,
      subject: content.subject,
      text: content.text,
      html: content.html,
      meta: { week, period: data.period, revenue: round(data.current.revenue), spend: round(data.current.spend) },
    });
    if (result.deduped) deduped += 1;
    else {
      queued += 1;
      emails.push(result.email);
    }
  }
  return { queued, deduped, emails, week, data };
}
