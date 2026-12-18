import { User } from '../models/User.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { Lead } from '../models/Lead.js';
import { Audience } from '../models/Audience.js';
import { Budget } from '../models/Budget.js';
import { Notification } from '../models/Notification.js';
import { TeamMember } from '../models/TeamMember.js';
import { createNotification } from './notificationService.js';
import { checkBudgetAlerts } from './budgetService.js';
import { startOfUTCDay, addDays } from '../utils/dates.js';
import { round } from '../utils/metrics.js';

/** Deterministic PRNG so seed results are stable between runs. */
function mulberry32(seed) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHANNEL_PROFILES = {
  google: { cpm: 24, ctr: 0.048, leadRate: 0.045, closeRate: 0.24, aov: 110, startOffset: -88, endOffset: 12 },
  facebook: { cpm: 13, ctr: 0.019, leadRate: 0.032, closeRate: 0.18, aov: 140, startOffset: -74, endOffset: 22 },
  instagram: { cpm: 16, ctr: 0.026, leadRate: 0.03, closeRate: 0.2, aov: 180, startOffset: -61, endOffset: 30 },
  linkedin: { cpm: 34, ctr: 0.01, leadRate: 0.038, closeRate: 0.26, aov: 620, startOffset: -52, endOffset: 18 },
  youtube: { cpm: 10, ctr: 0.013, leadRate: 0.02, closeRate: 0.17, aov: 150, startOffset: -42, endOffset: 26 },
  email: { cpm: 18, ctr: 0.06, leadRate: 0.035, closeRate: 0.18, aov: 130, startOffset: -33, endOffset: 28 },
};

const CAMPAIGN_TEMPLATES = [
  { channel: 'google', name: 'Search — High-intent demo requests', objective: 'leads', status: 'active', budget: 18000, dailyBudget: 240, tags: ['search', 'bottom-funnel'], description: 'Exact and phrase match search campaigns targeting commercial-intent keyword clusters.', audienceIndex: 0 },
  { channel: 'facebook', name: 'Retargeting — Cart abandoners', objective: 'sales', status: 'active', budget: 9500, dailyBudget: 130, tags: ['retargeting', 'dpa'], description: 'Dynamic product ads for visitors who added to cart but did not purchase.', audienceIndex: 1 },
  { channel: 'instagram', name: 'Creator-led brand awareness', objective: 'awareness', status: 'active', budget: 7200, dailyBudget: 95, tags: ['creator', 'awareness'], description: 'Reels and stories collaboration with niche creators in the productivity space.', audienceIndex: 2 },
  { channel: 'linkedin', name: 'ABM — Enterprise SaaS', objective: 'leads', status: 'active', budget: 24000, dailyBudget: 320, tags: ['abm', 'enterprise'], description: 'Account-based campaigns reaching marketing leaders at target enterprise accounts.', audienceIndex: 3 },
  { channel: 'youtube', name: 'Product launch pre-roll', objective: 'awareness', status: 'paused', budget: 12000, dailyBudget: 160, tags: ['launch', 'video'], description: '30-second pre-roll driving launch-week landing page visits and demo requests.', audienceIndex: 4 },
  { channel: 'email', name: 'Nurture — Trial activation', objective: 'retention', status: 'active', budget: 3200, dailyBudget: 45, tags: ['lifecycle', 'email'], description: 'Five-email onboarding sequence for new trial accounts, segmented by activation event.', audienceIndex: 0 },
  { channel: 'google', name: 'Performance Max — Brand defence', objective: 'sales', status: 'completed', budget: 6000, dailyBudget: 80, tags: ['brand', 'pmax'], description: 'Always-on brand defence against competitor conquesting during the spring push.', audienceIndex: 2 },
  { channel: 'linkedin', name: 'Q1 pipeline accelerator', objective: 'leads', status: 'draft', budget: 8000, dailyBudget: 110, tags: ['pipeline', 'planned'], description: 'Planned demand-gen sprint for the new quarter. Creative and targeting are still in review.', audienceIndex: 3 },
];

const AUDIENCE_TEMPLATES = [
  { name: 'High-intent SaaS buyers', description: 'Marketing and ops leaders actively researching campaign tooling.', demographics: { ageMin: 28, ageMax: 52, gender: 'all', locations: ['United States', 'Canada', 'United Kingdom'], interests: ['Marketing software', 'B2B SaaS', 'Growth'], devices: ['desktop', 'mobile'], income: 'high' }, estimatedSize: 850000 },
  { name: 'Returning shoppers — 30 days', description: 'Site visitors with a cart event in the last 30 days.', demographics: { ageMin: 22, ageMax: 48, gender: 'all', locations: ['United States'], interests: ['Online shopping', 'Deals'], devices: ['mobile', 'desktop'], income: 'middle' }, estimatedSize: 240000 },
  { name: 'Creative economy enthusiasts', description: 'Small business owners and freelancers interested in creator tooling.', demographics: { ageMin: 21, ageMax: 40, gender: 'all', locations: ['United States', 'Germany', 'Australia'], interests: ['Creator economy', 'Design', 'Photography'], devices: ['mobile', 'tablet'], income: 'middle' }, estimatedSize: 1250000 },
  { name: 'Enterprise marketing leaders', description: 'Director+ contacts at companies with 500+ employees.', demographics: { ageMin: 32, ageMax: 58, gender: 'all', locations: ['United States', 'United Kingdom', 'Singapore'], interests: ['Enterprise marketing', 'Demand generation', 'ABM'], devices: ['desktop'], income: 'high' }, estimatedSize: 96000 },
  { name: 'Early-career professionals', description: 'Graduates and junior professionals exploring productivity tools.', demographics: { ageMin: 20, ageMax: 30, gender: 'all', locations: ['United States', 'India', 'United Kingdom'], interests: ['Productivity', 'Career growth', 'Technology'], devices: ['mobile'], income: 'low' }, estimatedSize: 2100000 },
];

const TEAM_TEMPLATES = [
  { name: 'Maya Chen', email: 'maya.chen@northstar.demo', role: 'admin', title: 'Growth marketing lead', color: '#6D4AFF' },
  { name: 'Daniel Okafor', email: 'daniel.okafor@northstar.demo', role: 'manager', title: 'Paid social manager', color: '#0EA5A4' },
  { name: 'Priya Nair', email: 'priya.nair@northstar.demo', role: 'viewer', title: 'Marketing analyst', color: '#E0638B' },
];

const LEAD_PEOPLE = [
  ['Amelia Foster', 'Northwind Studio'], ['Marcus Lee', 'Brightline Labs'], ['Sofia Alvarez', 'Mesa Commerce'],
  ['Ethan Brooks', 'Quarry Digital'], ['Nina Patel', 'Loom & Co'], ['Oliver Grant', 'Fieldstack'],
  ['Aisha Rahman', 'Cobalt Health'], ['Lucas Meyer', 'Kite Analytics'], ['Grace Kim', 'Studio Pivot'],
  ['Noah Bennett', 'Harbor Retail'], ['Elena Rossi', 'Forma Design'], ['Jonah Wright', 'Summit Ops'],
  ['Priya Shah', 'Nimbus Cloud'], ['Theo Martin', 'Atlas Foods'], ['Hannah Klein', 'Orbit Labs'],
  ['Diego Santos', 'Cedar Finance'], ['Maya Thompson', 'Laurel Beauty'], ['Samir Khan', 'Relay Logistics'],
  ['Clara Jensen', 'North Peak'], ['Ben Carter', 'Tidewater Media'], ['Zoe Nguyen', 'Petal & Pine'],
  ['Rafael Costa', 'Vela Energy'], ['Ivy Patel', 'Juniper Learning'], ['Owen Hughes', 'Basecamp Supply'],
];

const LEAD_STATUSES = ['new', 'new', 'new', 'contacted', 'contacted', 'contacted', 'qualified', 'qualified', 'proposal', 'negotiation', 'won', 'won', 'lost'];

async function createTeam(workspaceId, ownerId, rng) {
  const created = [];
  for (let i = 0; i < TEAM_TEMPLATES.length; i += 1) {
    const t = TEAM_TEMPLATES[i];
    const user = await User.create({
      name: t.name,
      email: t.email,
      password: 'OrbitDemo123!',
      role: t.role,
      workspace: workspaceId,
      company: 'Northstar Labs',
      title: t.title,
      avatarColor: t.color,
      isActive: true,
      mustChangePassword: true,
    });
    const member = await TeamMember.create({
      workspace: workspaceId,
      user: user._id,
      name: t.name,
      email: t.email,
      role: t.role,
      title: t.title,
      status: 'active',
      invitedBy: ownerId,
      demo: true,
    });
    created.push(member);
  }
  return created;
}

export async function clearWorkspaceData(workspaceId, ownerId) {
  await Promise.all([
    CampaignMetric.deleteMany({ workspace: workspaceId }),
    Campaign.deleteMany({ workspace: workspaceId }),
    Lead.deleteMany({ workspace: workspaceId }),
    Audience.deleteMany({ workspace: workspaceId }),
    Budget.deleteMany({ workspace: workspaceId }),
    Notification.deleteMany({ workspace: workspaceId }),
    TeamMember.deleteMany({ workspace: workspaceId }),
  ]);
  await User.deleteMany({ workspace: workspaceId, _id: { $ne: ownerId } });
}

/**
 * Create a realistic, labelled demo workspace. All records are flagged `demo: true`;
 * the UI surfaces a "Sample data" badge and no external ad accounts are contacted.
 */
export async function seedWorkspace({ workspaceId, ownerId, includeTeam = false, days = 120, seed = 42 }) {
  const rng = mulberry32(seed);
  const today = startOfUTCDay(new Date());

  const audiences = [];
  for (const template of AUDIENCE_TEMPLATES) {
    const audience = await Audience.create({ ...template, workspace: workspaceId, createdBy: ownerId, demo: true });
    audiences.push(audience);
  }

  let team = [];
  if (includeTeam) team = await createTeam(workspaceId, ownerId, rng);

  const campaigns = [];
  for (const template of CAMPAIGN_TEMPLATES) {
    const profile = CHANNEL_PROFILES[template.channel];
    const startDate = addDays(today, profile.startOffset);
    const endDate = addDays(today, profile.endOffset);
    const campaign = await Campaign.create({
      workspace: workspaceId,
      createdBy: ownerId,
      name: template.name,
      channel: template.channel,
      status: template.status,
      objective: template.objective,
      description: template.description,
      startDate,
      endDate,
      totalBudget: template.budget,
      dailyBudget: template.dailyBudget,
      audience: audiences[template.audienceIndex]?._id,
      assignedTo: team.length ? team[campaigns.length % team.length].user : undefined,
      tags: template.tags,
      landingUrl: 'https://example.com/campaign',
      notes: 'Seeded demonstration campaign. Metrics are simulated locally.',
      demo: true,
    });
    campaigns.push({ doc: campaign, template, profile });

    await Budget.create({
      workspace: workspaceId,
      campaign: campaign._id,
      amount: template.budget,
      periodStart: startDate,
      periodEnd: endDate,
      alertThreshold: 80,
      notes: 'Seeded budget. Spend is calculated live from campaign metrics.',
      demo: true,
    });
  }

  let totalSpend = 0;
  for (const { doc: campaign, template, profile } of campaigns) {
    if (template.status === 'draft') continue;
    let campaignSpend = 0;
    const metrics = [];
    const end = campaign.status === 'completed' ? addDays(today, -12) : campaign.status === 'paused' ? addDays(today, -7) : today;
    const start = new Date(Math.max(new Date(campaign.startDate), addDays(today, -days)));

    for (let cursor = new Date(start); cursor <= end; cursor = addDays(cursor, 1)) {
      const dayIndex = Math.round((cursor - start) / 86400000);
      // A gentle upward trend plus weekly seasonality makes charts feel like a real account.
      const trend = 0.85 + (dayIndex / Math.max(1, days)) * 0.3;
      const weekday = cursor.getUTCDay();
      const seasonality = weekday === 0 || weekday === 6 ? 0.72 : 1;
      const noise = 0.8 + rng() * 0.45;
      const spend = round(campaign.dailyBudget * trend * seasonality * noise);
      const impressions = Math.round((spend / profile.cpm) * 1000 * (0.9 + rng() * 0.2));
      const clicks = Math.max(1, Math.round(impressions * profile.ctr * (0.85 + rng() * 0.3)));
      const leads = Math.max(0, Math.round(clicks * profile.leadRate * (0.8 + rng() * 0.4)));
      const conversions = Math.min(leads, Math.max(0, Math.round(leads * profile.closeRate * (0.75 + rng() * 0.5))));
      const revenue = round(conversions * profile.aov * (0.85 + rng() * 0.35));
      campaignSpend += spend;
      metrics.push({
        workspace: workspaceId,
        campaign: campaign._id,
        date: new Date(cursor),
        channel: campaign.channel,
        impressions,
        clicks,
        leads,
        conversions,
        spend,
        revenue,
        source: 'demo',
      });
    }

    if (metrics.length) await CampaignMetric.insertMany(metrics);
    campaign.spent = round(campaignSpend);
    totalSpend += campaignSpend;
    await campaign.save({ validateBeforeSave: false });
  }

  // Leads are attached to campaigns on the same channel, mimicking inbound capture.
  const leads = [];
  for (let i = 0; i < 46; i += 1) {
    const [name, company] = LEAD_PEOPLE[i % LEAD_PEOPLE.length];
    const channelCampaigns = campaigns.filter((c) => c.doc.status !== 'draft');
    const campaign = channelCampaigns[Math.floor(rng() * channelCampaigns.length)];
    const status = LEAD_STATUSES[Math.floor(rng() * LEAD_STATUSES.length)];
    const createdAt = addDays(today, -Math.floor(rng() * 55));
    const value = Math.round((400 + rng() * 9600) / 50) * 50;
    leads.push({
      workspace: workspaceId,
      name: i >= LEAD_PEOPLE.length ? `${name.split(' ')[0]} ${['Grant', 'Silva', 'Ibrahim', 'Park', 'Bauer'][i % 5]}` : name,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}${i}@${company.toLowerCase().replace(/[^a-z]+/g, '')}.demo`,
      phone: `+1 (415) 555-${String(1000 + i).slice(-4)}`,
      company,
      jobTitle: ['Head of Growth', 'Marketing Manager', 'Founder', 'Demand Gen Lead', 'CMO'][i % 5],
      status,
      source: campaign.doc.channel,
      campaign: campaign.doc._id,
      assignedTo: team.length ? team[i % team.length].user : undefined,
      value,
      notes: status === 'new' ? 'Inbound demo request. Needs first follow-up.' : 'Qualified through discovery call.',
      tags: [campaign.doc.channel, status === 'won' ? 'customer' : 'inbound'],
      lastContactedAt: status === 'new' ? undefined : addDays(createdAt, 2),
      wonAt: status === 'won' ? addDays(createdAt, 6) : undefined,
      createdAt,
      updatedAt: createdAt,
      demo: true,
    });
  }
  await Lead.insertMany(leads);

  await TeamMember.updateMany({ workspace: workspaceId }, { $set: { assignedCampaigns: campaigns.slice(0, 3).map((c) => c.doc._id) } });

  await createNotification({
    workspace: workspaceId,
    type: 'system',
    severity: 'info',
    title: 'Your demo workspace is ready',
    message: `${campaigns.length} campaigns, ${leads.length} leads and full budget history were seeded. Everything is labelled Sample data and stored in MongoDB.`,
    link: '/dashboard',
    demo: true,
  });
  await createNotification({
    workspace: workspaceId,
    type: 'campaign',
    severity: 'success',
    title: 'Campaign update: Creator-led brand awareness',
    message: 'Instagram campaign moved to Active. Daily budget is $95 with a $7,200 total cap.',
    link: '/campaigns',
    demo: true,
  });
  await createNotification({
    workspace: workspaceId,
    type: 'lead',
    severity: 'info',
    title: `${leads.filter((l) => l.status === 'new').length} new leads need follow-up`,
    message: 'Review inbound leads from the last 7 days and assign an owner.',
    link: '/leads',
    demo: true,
  });

  await checkBudgetAlerts(workspaceId);

  return {
    campaigns: campaigns.length,
    leads: leads.length,
    audiences: audiences.length,
    team: team.length,
    spend: round(totalSpend),
  };
}

export async function seedDemoAccount() {
  const email = 'demo@orbit.io';
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: 'Alex Morgan',
      email,
      password: 'Demo1234!',
      role: 'owner',
      company: 'Northstar Labs',
      title: 'Head of Growth',
      primaryColor: '#6D4AFF',
      theme: 'light',
    });
    user.workspace = user._id;
    await user.save();
  }
  await clearWorkspaceData(user._id, user._id);
  user.workspace = user._id;
  await user.save();
  const summary = await seedWorkspace({ workspaceId: user._id, ownerId: user._id, includeTeam: true, days: 120 });
  return { user: { email, password: 'Demo1234!' }, ...summary };
}
