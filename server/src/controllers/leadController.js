import mongoose from 'mongoose';
import { Lead } from '../models/Lead.js';
import { Campaign } from '../models/Campaign.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logRequestActivity } from '../services/activityService.js';
import { notFound, badRequest } from '../utils/ApiError.js';
import { getPagination, pagedResult } from '../utils/pagination.js';
import { createNotification } from '../services/notificationService.js';
import { round } from '../utils/metrics.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function filterFor(workspaceId, query) {
  const filter = { workspace: workspaceId };
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.source && query.source !== 'all') filter.source = query.source;
  if (query.campaign) filter.campaign = query.campaign;
  if (query.assignedTo) filter.assignedTo = query.assignedTo;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { company: rx }, { phone: rx }];
  }
  return filter;
}

export const listLeads = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const { page, limit, skip } = getPagination(query);
  const [leads, total, statusRows, sourceRows] = await Promise.all([
    Lead.find(filterFor(req.workspaceId, query))
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('campaign', 'name channel')
      .populate('assignedTo', 'name avatarColor')
      .lean(),
    Lead.countDocuments(filterFor(req.workspaceId, query)),
    Lead.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
      { $group: { _id: '$status', count: { $sum: 1 }, value: { $sum: '$value' } } },
    ]),
    Lead.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
      { $group: { _id: '$source', count: { $sum: 1 } } },
    ]),
  ]);

  const summary = {
    total: 0,
    pipelineValue: 0,
    wonValue: 0,
    byStatus: {},
    bySource: Object.fromEntries(sourceRows.map((row) => [row._id, row.count])),
  };
  statusRows.forEach((row) => {
    summary.byStatus[row._id] = row.count;
    summary.total += row.count;
    if (!['won', 'lost'].includes(row._id)) summary.pipelineValue += row.value;
    if (row._id === 'won') summary.wonValue += row.value;
  });
  summary.pipelineValue = round(summary.pipelineValue);
  summary.wonValue = round(summary.wonValue);

  res.json({ success: true, ...pagedResult(leads, total, { page, limit }), summary });
});

export const createLead = asyncHandler(async (req, res) => {
  if (req.body.campaign) {
    const campaign = await Campaign.countDocuments({ _id: req.body.campaign, workspace: req.workspaceId });
    if (!campaign) throw badRequest('Select a campaign from your workspace');
  }
  const lead = await Lead.create({ ...req.body, workspace: req.workspaceId, assignedTo: req.body.assignedTo || undefined });
  await createNotification({
    workspace: req.workspaceId,
    type: 'lead',
    severity: 'info',
    title: `New lead: ${lead.name}`,
    message: `${lead.name}${lead.company ? ` from ${lead.company}` : ''} was added to the pipeline via ${lead.source}.`,
    link: '/leads',
    meta: { leadId: lead._id },
  });
  const populated = await Lead.findById(lead._id).populate('campaign', 'name channel').populate('assignedTo', 'name avatarColor');
  await logRequestActivity(req, { action: 'lead.created', entityType: 'lead', entityId: lead._id, summary: `Added lead ${lead.name}${lead.company ? ` (${lead.company})` : ''} from ${lead.source}.`, meta: { status: lead.status, source: lead.source } });
  res.status(201).json({ success: true, message: 'Lead added', lead: populated });
});

export const getLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, workspace: req.workspaceId })
    .populate('campaign', 'name channel status')
    .populate('assignedTo', 'name email avatarColor');
  if (!lead) throw notFound('Lead not found');
  res.json({ success: true, lead });
});

export const updateLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!lead) throw notFound('Lead not found');
  const previousStatus = lead.status;
  Object.assign(lead, req.body);
  if (lead.status === 'won' && previousStatus !== 'won') lead.wonAt = new Date();
  await lead.save();
  if (lead.status === 'won' && previousStatus !== 'won') {
    await createNotification({
      workspace: req.workspaceId,
      type: 'lead',
      severity: 'success',
      title: `Lead converted: ${lead.name}`,
      message: `${lead.name} is now a customer. Closed value: $${(lead.value || 0).toLocaleString()}.`,
      link: '/leads',
      meta: { leadId: lead._id },
    });
  }
  const populated = await Lead.findById(lead._id).populate('campaign', 'name channel').populate('assignedTo', 'name avatarColor');
  await logRequestActivity(req, { action: 'lead.updated', entityType: 'lead', entityId: lead._id, summary: `Updated lead ${lead.name}${previousStatus !== lead.status ? ` (stage ${previousStatus} → ${lead.status})` : ''}.`, meta: { status: lead.status } });
  res.json({ success: true, message: 'Lead updated', lead: populated });
});

export const updateLeadStatus = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!lead) throw notFound('Lead not found');
  lead.status = req.body.status;
  if (lead.status === 'won') lead.wonAt = new Date();
  if (lead.status !== 'new') lead.lastContactedAt = new Date();
  await lead.save();
  await logRequestActivity(req, { action: 'lead.status_changed', entityType: 'lead', entityId: lead._id, summary: `Moved lead ${lead.name} to ${lead.status}.`, meta: { status: lead.status } });
  res.json({ success: true, message: 'Lead status updated', lead });
});

export const assignLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!lead) throw notFound('Lead not found');
  lead.assignedTo = req.body.assignedTo || undefined;
  lead.lastContactedAt = new Date();
  await lead.save();
  const populated = await Lead.findById(lead._id).populate('assignedTo', 'name avatarColor');
  res.json({ success: true, message: 'Lead assignment saved', lead: populated });
});

export const convertLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!lead) throw notFound('Lead not found');
  if (lead.status === 'won') throw badRequest('This lead is already marked as won');
  lead.status = 'won';
  lead.wonAt = new Date();
  if (typeof req.body.value === 'number') lead.value = req.body.value;
  await lead.save();
  await createNotification({
    workspace: req.workspaceId,
    type: 'lead',
    severity: 'success',
    title: `Deal won: ${lead.name}`,
    message: `${lead.name} converted with a value of $${lead.value.toLocaleString()}.`,
    link: '/leads',
    meta: { leadId: lead._id },
  });
  await logRequestActivity(req, { action: 'lead.converted', entityType: 'lead', entityId: lead._id, summary: `Converted lead ${lead.name} with a value of $${Number(lead.value || 0).toLocaleString()}.`, meta: { value: lead.value } });
  res.json({ success: true, message: 'Lead converted', lead });
});

export const deleteLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId });
  if (!lead) throw notFound('Lead not found');
  await logRequestActivity(req, { action: 'lead.deleted', entityType: 'lead', entityId: lead._id, summary: `Deleted lead ${lead.name}.` });
  res.json({ success: true, message: 'Lead deleted' });
});
