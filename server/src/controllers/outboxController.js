import { env } from '../config/env.js';
import { EmailOutbox } from '../models/EmailOutbox.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notFound } from '../utils/ApiError.js';
import { deliverEmail, isSmtpConfigured, processOutbox, queueAndProcess } from '../services/emailService.js';
import { nextDigestAt, queueWeeklyDigest } from '../services/digestService.js';
import { logActivity } from '../services/activityService.js';

export function viewEmail(email) {
  return {
    _id: email._id,
    to: email.to,
    subject: email.subject,
    preview: String(email.text || '').slice(0, 180),
    body: String(email.text || ''),
    type: email.type,
    status: email.status,
    transport: email.transport || '',
    attempts: email.attempts || 0,
    error: email.error || '',
    sentAt: email.sentAt || null,
    createdAt: email.createdAt,
    meta: email.meta || {},
  };
}

export const listOutbox = asyncHandler(async (req, res) => {
  const { page, limit, status, type } = req.validatedQuery || req.query;
  const filter = { workspace: req.workspaceId };
  if (status) filter.status = status;
  if (type) filter.type = type;

  const [items, total, counts] = await Promise.all([
    EmailOutbox.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    EmailOutbox.countDocuments(filter),
    EmailOutbox.aggregate([{ $match: { workspace: req.workspaceId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const summary = { queued: 0, sent: 0, failed: 0 };
  for (const row of counts) summary[row._id] = row.count;

  res.json({
    success: true,
    items: items.map(viewEmail),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    summary,
    schedule: {
      enabled: env.schedulerEnabled && env.nodeEnv !== 'test',
      intervalMinutes: Math.round(env.schedulerIntervalMs / 60000),
      nextDigestAt: nextDigestAt(),
      digestDay: 'Monday (UTC)',
      transport: isSmtpConfigured() ? 'smtp' : 'console',
    },
  });
});

export const sendTestEmail = asyncHandler(async (req, res) => {
  const transport = isSmtpConfigured() ? 'smtp' : 'console';
  const { email } = await queueAndProcess({
    workspace: req.workspaceId,
    to: req.user.email,
    type: 'test',
    subject: 'Orbit test email',
    text: `Hi ${req.user.name || 'there'},\n\nThis is a test message from Orbit's email outbox. If you can read this in your inbox, SMTP delivery is working.\n\n— Orbit Marketing Suite`,
    meta: { requestedBy: req.user.email },
  });
  await logActivity(req.workspaceId, req.user, {
    action: 'email.test_sent',
    entityType: 'outbox',
    entityId: email._id,
    summary: `Test email queued to ${email.to}; delivery status: ${email.status} via ${transport} transport.`,
    ip: req.ip || '',
  });
  res.json({
    success: true,
    ok: email.status === 'sent',
    transport,
    message:
      email.status === 'sent'
        ? transport === 'smtp'
          ? `Test email sent to ${email.to} through SMTP.`
          : `No SMTP server is configured, so the test email was delivered to the console transport and recorded in the outbox for ${email.to}. Set SMTP_HOST, SMTP_USER and SMTP_PASS to send real mail.`
        : `Test email failed: ${email.error}`,
    email: viewEmail(email),
  });
});

export const queueDigest = asyncHandler(async (req, res) => {
  const result = await queueWeeklyDigest(req.workspaceId);
  const delivered = await processOutbox({ workspace: req.workspaceId });
  await logActivity(req.workspaceId, req.user, {
    action: 'digest.queued',
    entityType: 'outbox',
    summary: `Weekly digest queued for ${result.queued} recipient${result.queued === 1 ? '' : 's'} (week ${result.week})${result.deduped ? `; ${result.deduped} already had this week's digest` : ''}.`,
    ip: req.ip || '',
    meta: { week: result.week, queued: result.queued, deduped: result.deduped },
  });
  res.json({
    success: true,
    ok: true,
    queued: result.queued,
    deduped: result.deduped,
    week: result.week,
    processed: delivered.processed,
    sent: delivered.sent,
    failed: delivered.failed,
    emails: result.emails.map(viewEmail),
    message: result.queued
      ? `Weekly digest queued for ${result.queued} recipient${result.queued === 1 ? '' : 's'} and processed (${delivered.sent} sent).`
      : `This week's digest (${result.week}) was already queued for every owner and admin.`,
  });
});

export const processQueue = asyncHandler(async (req, res) => {
  const delivered = await processOutbox({ workspace: req.workspaceId });
  res.json({
    success: true,
    ...delivered,
    items: delivered.items.map(viewEmail),
    message: delivered.processed
      ? `Processed ${delivered.processed} queued email${delivered.processed === 1 ? '' : 's'}: ${delivered.sent} sent, ${delivered.failed} failed.`
      : 'No queued emails to deliver.',
  });
});

export const retryEmail = asyncHandler(async (req, res) => {
  const email = await EmailOutbox.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!email) throw notFound('Email not found');
  email.status = 'queued';
  email.error = '';
  await email.save();
  await deliverEmail(email);
  res.json({
    success: true,
    ok: email.status === 'sent',
    message: email.status === 'sent' ? `Email to ${email.to} was delivered.` : `Retry failed: ${email.error}`,
    email: viewEmail(email),
  });
});
