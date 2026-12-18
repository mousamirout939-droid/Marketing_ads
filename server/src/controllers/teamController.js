import crypto from 'node:crypto';
import { TeamMember } from '../models/TeamMember.js';
import { User } from '../models/User.js';
import { Campaign } from '../models/Campaign.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logRequestActivity } from '../services/activityService.js';
import { notFound, badRequest, forbidden } from '../utils/ApiError.js';
import { createNotification } from '../services/notificationService.js';

function randomPassword() {
  return `Orbit!${crypto.randomBytes(5).toString('hex')}`;
}

export const listTeam = asyncHandler(async (req, res) => {
  const [members, owner, campaigns] = await Promise.all([
    TeamMember.find({ workspace: req.workspaceId })
      .populate('user', 'name email role isActive lastLoginAt avatarColor')
      .populate('assignedCampaigns', 'name channel status')
      .sort({ createdAt: 1 })
      .lean(),
    User.findById(req.workspaceId).select('name email company role lastLoginAt avatarColor title').lean(),
    Campaign.find({ workspace: req.workspaceId }).select('name channel status assignedTo totalBudget').lean(),
  ]);

  res.json({
    success: true,
    members,
    owner,
    campaigns,
    permissions: {
      note: 'Owners manage billing and team roles. Admins manage campaigns, leads, budgets and team. Managers edit campaigns, leads and audiences. Viewers have read-only access.',
    },
  });
});

export const createMember = asyncHandler(async (req, res) => {
  const { name, email, role, title, password } = req.body;
  if (req.user.role !== 'owner' && role === 'admin') {
    throw forbidden('Only the workspace owner can add another admin');
  }
  const existing = await User.findOne({ email });
  if (existing) throw badRequest('That email already belongs to an account. Use a different email or ask them to join your workspace.');

  const tempPassword = password || randomPassword();
  const user = await User.create({
    name,
    email,
    password: tempPassword,
    role,
    workspace: req.workspaceId,
    company: req.user.company,
    title: title || 'Team member',
    avatarColor: ['#6D4AFF', '#0EA5A4', '#E0638B', '#E8A23A', '#3B82F6'][Math.floor(Math.random() * 5)],
    mustChangePassword: true,
  });
  const member = await TeamMember.create({
    workspace: req.workspaceId,
    user: user._id,
    name,
    email,
    role,
    title: title || 'Team member',
    status: 'active',
    invitedBy: req.user._id,
  });
  await createNotification({
    workspace: req.workspaceId,
    type: 'team',
    severity: 'info',
    title: `${name} joined the workspace`,
    message: `${name} was added as ${role}. They can sign in with the temporary password shared by the workspace owner.`,
    link: '/team',
  });
  await logRequestActivity(req, { action: 'team.member_added', entityType: 'team', entityId: member._id, summary: `Added ${name} as ${role}.`, meta: { role } });
  res.status(201).json({
    success: true,
    message: 'Team member added',
    member,
    temporaryPassword: password ? undefined : tempPassword,
    signInEmail: email,
  });
});

export const updateMember = asyncHandler(async (req, res) => {
  const member = await TeamMember.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!member) throw notFound('Team member not found');
  if (member.user.equals(req.user._id)) throw badRequest('You cannot change your own role or access here');
  if (req.user.role !== 'owner' && (member.role === 'admin' || req.body.role === 'admin')) {
    throw forbidden('Only the workspace owner can change admin access');
  }
  Object.assign(member, req.body);
  await member.save();
  await User.updateOne(
    { _id: member.user },
    { role: member.role, title: member.title, isActive: member.status !== 'disabled' }
  );
  await logRequestActivity(req, { action: 'team.member_updated', entityType: 'team', entityId: member._id, summary: `Updated ${member.name} (${member.role}, ${member.status}).`, meta: { role: member.role, status: member.status } });
  res.json({ success: true, message: 'Team member updated', member });
});

export const assignCampaigns = asyncHandler(async (req, res) => {
  const member = await TeamMember.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!member) throw notFound('Team member not found');
  const allowed = await Campaign.find({ _id: { $in: req.body.campaignIds }, workspace: req.workspaceId }).select('_id').lean();
  const ids = allowed.map((c) => c._id);
  member.assignedCampaigns = ids;
  await member.save();
  await Campaign.updateMany({ workspace: req.workspaceId, assignedTo: member.user }, { $unset: { assignedTo: 1 } });
  await Campaign.updateMany({ _id: { $in: ids }, workspace: req.workspaceId }, { assignedTo: member.user });
  await createNotification({
    workspace: req.workspaceId,
    type: 'team',
    severity: 'info',
    title: `Campaign assignments updated for ${member.name}`,
    message: ids.length ? `${member.name} now owns ${ids.length} campaign${ids.length === 1 ? '' : 's'}.` : `${member.name} has no assigned campaigns.`,
    link: '/team',
  });
  res.json({ success: true, message: 'Campaign assignments updated', member });
});

export const removeMember = asyncHandler(async (req, res) => {
  const member = await TeamMember.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!member) throw notFound('Team member not found');
  if (member.user.equals(req.user._id)) throw badRequest('You cannot remove yourself from the workspace');
  if (member.role === 'admin' && req.user.role !== 'owner') throw forbidden('Only the owner can remove an admin');
  await Campaign.updateMany({ workspace: req.workspaceId, assignedTo: member.user }, { $unset: { assignedTo: 1 } });
  await TeamMember.deleteOne({ _id: member._id });
  await User.updateOne({ _id: member.user }, { isActive: false });
  await logRequestActivity(req, { action: 'team.member_removed', entityType: 'team', entityId: member._id, summary: `Removed ${member.name} from the workspace.` });
  res.json({ success: true, message: `${member.name} was removed from the workspace` });
});
