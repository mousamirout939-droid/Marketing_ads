import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { EmailOutbox } from '../models/EmailOutbox.js';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

let transporter = null;

export function isSmtpConfigured() {
  return Boolean(env.smtp.host);
}

function getTransport() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
}

export function wrapEmailHtml(title, paragraphs, cta) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 12px;line-height:1.55;color:#2a2344;font-size:14px">${p}</p>`).join('');
  const button = cta
    ? `<p style="margin:20px 0 4px"><a href="${cta.url}" style="display:inline-block;background:#6D4AFF;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:13px">${cta.label}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f3fb;font-family:system-ui,-apple-system,'Segoe UI',sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;border:1px solid #e8e3fa">
    <p style="margin:0 0 18px;font-weight:700;color:#6D4AFF;font-size:15px">Orbit<span style="color:#17b98a">.</span></p>
    <h1 style="margin:0 0 14px;font-size:19px;color:#17122e">${title}</h1>
    ${body}${button}
    <p style="margin:22px 0 0;font-size:11px;color:#8b83a6;line-height:1.5">Sent by Orbit Marketing Suite. Figures are calculated from the records stored in your workspace.</p>
  </div>
</body></html>`;
}

/** Add a message to the outbox. A dedupeKey prevents duplicates across repeated scheduler ticks. */
export async function queueEmail(data) {
  if (data.dedupeKey) {
    const existing = await EmailOutbox.findOne({ dedupeKey: data.dedupeKey });
    if (existing) return { email: existing, deduped: true };
  }
  try {
    const email = await EmailOutbox.create({
      workspace: data.workspace,
      to: String(data.to || '').trim().toLowerCase(),
      subject: data.subject,
      text: data.text,
      html: data.html || '',
      type: data.type || 'system',
      dedupeKey: data.dedupeKey,
      meta: data.meta || {},
    });
    return { email, deduped: false };
  } catch (error) {
    // Unique dedupeKey race between two workers: return the winner.
    if (error?.code === 11000 && data.dedupeKey) {
      const existing = await EmailOutbox.findOne({ dedupeKey: data.dedupeKey });
      if (existing) return { email: existing, deduped: true };
    }
    throw error;
  }
}

/**
 * Deliver one outbox message. With SMTP_HOST configured it sends through
 * nodemailer; otherwise it records the message as sent via the `console`
 * transport (rendered and written to the structured log, nothing leaves the server).
 */
export async function deliverEmail(email) {
  const transport = getTransport();
  email.attempts = (email.attempts || 0) + 1;
  try {
    if (transport) {
      await transport.sendMail({
        from: env.smtp.from,
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html || undefined,
      });
      email.transport = 'smtp';
    } else {
      email.transport = 'console';
      logger.info('email.console_transport', { id: String(email._id), to: email.to, subject: email.subject, chars: email.text.length });
    }
    email.status = 'sent';
    email.error = '';
    email.sentAt = new Date();
  } catch (error) {
    email.status = 'failed';
    email.error = String(error?.message || 'Delivery failed').slice(0, 400);
    logger.error('email.delivery_failed', { id: String(email._id), to: email.to, error: email.error });
  }
  await email.save();
  return email;
}

/** Deliver queued messages, oldest first. Optionally scoped to one workspace. */
export async function processOutbox({ workspace, limit = 25, ids = null } = {}) {
  const filter = { status: 'queued' };
  if (workspace) filter.workspace = workspace;
  if (Array.isArray(ids)) filter._id = { $in: ids };
  const queued = await EmailOutbox.find(filter).sort({ createdAt: 1 }).limit(Math.min(limit, 100));
  const items = [];
  for (const email of queued) items.push(await deliverEmail(email));
  return {
    processed: items.length,
    sent: items.filter((e) => e.status === 'sent').length,
    failed: items.filter((e) => e.status === 'failed').length,
    items,
  };
}

export async function queueAndProcess(data) {
  const { email, deduped } = await queueEmail(data);
  if (email.status === 'queued') await deliverEmail(email);
  return { email, deduped };
}

export async function workspaceRecipients(workspaceId) {
  return User.find({ workspace: workspaceId, isActive: true, role: { $in: ['owner', 'admin'] } })
    .select('name email role')
    .sort({ role: 1, createdAt: 1 })
    .lean();
}

/**
 * Queue one email per workspace owner/admin for a budget-alert notification.
 * Deduped per notification+recipient so read-triggered alerts never email twice.
 */
export async function queueBudgetAlertEmail(workspaceId, notification) {
  if (!notification || notification.type !== 'budget_alert') return [];
  const recipients = await workspaceRecipients(workspaceId);
  const queued = [];
  for (const user of recipients) {
    const link = `${env.appUrl.replace(/\/$/, '')}/app${notification.link || '/budgets'}`;
    const { email, deduped } = await queueEmail({
      workspace: workspaceId,
      to: user.email,
      type: 'budget_alert',
      subject: notification.title,
      text: `${notification.message}\n\nOpen Orbit to review the budget: ${link}\n\nYou receive this because you are an owner or admin of this workspace.`,
      html: wrapEmailHtml(notification.title, [notification.message], { label: 'Open budgets', url: link }),
      dedupeKey: `alert:${notification._id}:${user._id}`,
      meta: { notificationId: String(notification._id), budgetId: notification.meta?.budgetId || '' },
    });
    if (!deduped) queued.push(email);
  }
  return queued;
}
