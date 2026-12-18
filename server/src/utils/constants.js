export const ROLES = ['owner', 'admin', 'manager', 'viewer'];

export const ROLE_RANK = { viewer: 1, manager: 2, admin: 3, owner: 4 };

export const CHANNELS = [
  { id: 'google', label: 'Google Ads', short: 'Google', color: '#4285F4' },
  { id: 'facebook', label: 'Facebook Ads', short: 'Facebook', color: '#1877F2' },
  { id: 'instagram', label: 'Instagram Ads', short: 'Instagram', color: '#E1306C' },
  { id: 'linkedin', label: 'LinkedIn Ads', short: 'LinkedIn', color: '#0A66C2' },
  { id: 'youtube', label: 'YouTube Ads', short: 'YouTube', color: '#FF0033' },
  { id: 'email', label: 'Email Marketing', short: 'Email', color: '#7C5CFC' },
];

export const CHANNEL_IDS = CHANNELS.map((c) => c.id);

export const CAMPAIGN_STATUS = ['draft', 'active', 'paused', 'completed'];

export const LEAD_STATUS = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

export const LEAD_STATUS_LABELS = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

export const CAMPAIGN_OBJECTIVES = [
  'awareness',
  'traffic',
  'leads',
  'sales',
  'engagement',
  'retention',
];

export const NOTIFICATION_TYPES = ['budget_alert', 'campaign', 'lead', 'team', 'system'];

export const AUDIENCE_DEVICES = ['mobile', 'desktop', 'tablet', 'connected_tv'];

export const PERMISSIONS = {
  owner: ['*'],
  admin: ['campaign:write', 'lead:write', 'audience:write', 'budget:write', 'team:write', 'settings:write', 'report:read'],
  manager: ['campaign:write', 'lead:write', 'audience:write', 'budget:write', 'report:read'],
  viewer: ['report:read'],
};

export function can(role, action) {
  const allowed = PERMISSIONS[role] || [];
  return allowed.includes('*') || allowed.includes(action);
}
