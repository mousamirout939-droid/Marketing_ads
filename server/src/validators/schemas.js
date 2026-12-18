import { z } from 'zod';
import { CAMPAIGN_STATUS, CHANNEL_IDS, LEAD_STATUS, ROLES, CAMPAIGN_OBJECTIVES } from '../utils/constants.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const dateString = z.coerce.date({ invalid_type_error: 'Enter a valid date' });

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters').max(72, 'Password is too long'),
  company: z.string().trim().max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
  twoFactorCode: z.string().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code').optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
});

export const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Use at least 8 characters').max(72),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z.string().min(8, 'Use at least 8 characters').max(72),
});

export const paginationQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.string().max(40).optional(),
};

const campaignBaseSchema = z.object({
    name: z.string().trim().min(2, 'Give the campaign a name').max(120),
    channel: z.enum(CHANNEL_IDS),
    status: z.enum(CAMPAIGN_STATUS).default('draft'),
    objective: z.enum(CAMPAIGN_OBJECTIVES).default('leads'),
    description: z.string().trim().max(600).optional().default(''),
    startDate: dateString,
    endDate: dateString,
    totalBudget: z.coerce.number().min(0).max(100_000_000).default(0),
    dailyBudget: z.coerce.number().min(0).max(1_000_000).default(0),
    audience: objectId.optional().nullable(),
    assignedTo: objectId.optional().nullable(),
    tags: z.array(z.string().trim().max(30)).max(10).optional().default([]),
    landingUrl: z.union([z.string().trim().url('Enter a valid URL'), z.literal(''), z.null()]).optional(),
    notes: z.string().trim().max(1000).optional().default(''),
});

export const campaignCreateSchema = campaignBaseSchema.superRefine((data, ctx) => {
  if (data.endDate < data.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be after the start date' });
  }
});

export const campaignUpdateSchema = campaignBaseSchema.partial().superRefine((data, ctx) => {
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be after the start date' });
  }
});
export const campaignStatusSchema = z.object({ status: z.enum(CAMPAIGN_STATUS) });

export const campaignQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum([...CAMPAIGN_STATUS, 'all']).optional(),
  channel: z.enum([...CHANNEL_IDS, 'all']).optional(),
  audience: objectId.optional(),
  assignedTo: objectId.optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const leadCreateSchema = z.object({
  name: z.string().trim().min(2, 'Enter the lead name').max(100),
  email: z.union([z.string().trim().toLowerCase().email('Enter a valid email'), z.literal('')]).optional(),
  phone: z.string().trim().max(32).optional().default(''),
  company: z.string().trim().max(120).optional().default(''),
  jobTitle: z.string().trim().max(120).optional().default(''),
  status: z.enum(LEAD_STATUS).default('new'),
  source: z.string().trim().max(30).optional().default('google'),
  campaign: objectId.optional().nullable(),
  assignedTo: objectId.optional().nullable(),
  value: z.coerce.number().min(0).max(100_000_000).default(0),
  notes: z.string().trim().max(2000).optional().default(''),
  tags: z.array(z.string().trim().max(30)).max(10).optional().default([]),
});
export const leadUpdateSchema = leadCreateSchema.partial();
export const leadStatusSchema = z.object({ status: z.enum(LEAD_STATUS) });
export const leadAssignSchema = z.object({ assignedTo: objectId.nullable() });
export const leadConvertSchema = z.object({ value: z.coerce.number().min(0).optional() });

export const leadQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum([...LEAD_STATUS, 'all']).optional(),
  source: z.string().optional(),
  campaign: objectId.optional(),
  assignedTo: objectId.optional(),
});

export const audienceCreateSchema = z.object({
  name: z.string().trim().min(2, 'Name this audience').max(100),
  description: z.string().trim().max(500).optional().default(''),
  demographics: z
    .object({
      ageMin: z.coerce.number().int().min(13).max(100).default(18),
      ageMax: z.coerce.number().int().min(13).max(100).default(65),
      gender: z.enum(['all', 'female', 'male', 'other']).default('all'),
      locations: z.array(z.string().trim().max(60)).max(20).optional().default([]),
      interests: z.array(z.string().trim().max(60)).max(20).optional().default([]),
      devices: z.array(z.enum(['mobile', 'desktop', 'tablet', 'connected_tv'])).max(4).optional().default([]),
      income: z.enum(['any', 'low', 'middle', 'high']).default('any'),
    })
    .optional(),
  estimatedSize: z.coerce.number().min(0).max(2_000_000_000).default(0),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
});
export const audienceUpdateSchema = audienceCreateSchema.partial();

export const budgetCreateSchema = z.object({
  campaign: objectId,
  amount: z.coerce.number().min(1, 'Budget must be greater than zero').max(100_000_000),
  periodStart: dateString,
  periodEnd: dateString,
  alertThreshold: z.coerce.number().min(1).max(100).default(80),
  notes: z.string().trim().max(500).optional().default(''),
});
export const budgetUpdateSchema = budgetCreateSchema.partial();

export const teamCreateSchema = z.object({
  name: z.string().trim().min(2, 'Enter the team member name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  role: z.enum(ROLES.filter((r) => r !== 'owner')).default('viewer'),
  title: z.string().trim().max(80).optional().default('Team member'),
  password: z.string().min(8, 'Use at least 8 characters').max(72).optional(),
});
export const teamUpdateSchema = z.object({
  role: z.enum(ROLES.filter((r) => r !== 'owner')).optional(),
  title: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'invited', 'disabled']).optional(),
});
export const teamAssignSchema = z.object({ campaignIds: z.array(objectId).max(100).default([]) });

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(32).optional(),
  timezone: z.string().trim().max(60).optional(),
  avatarColor: z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a hex colour').optional(),
});
export const companyUpdateSchema = z.object({
  company: z.string().trim().min(2, 'Enter your company name').max(120),
});
export const preferencesUpdateSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  emailAlerts: z.boolean().optional(),
});

export const reportQuerySchema = z.object({
  format: z.enum(['csv', 'pdf', 'xlsx']).default('csv'),
  range: z.enum(['7d', '30d', '90d', 'today', 'custom']).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  channel: z.enum([...CHANNEL_IDS, 'all']).optional(),
});

/* ------------------------------------------------------------------ */
/* Forecast, integrations, outbox and activity                         */
/* ------------------------------------------------------------------ */

export const forecastQuerySchema = z.object({
  lookback: z.coerce.number().int().min(7).max(90).optional().default(30),
  horizon: z.coerce.number().int().min(7).max(90).optional().default(30),
});

const shiftSchema = z.object({
  from: z.enum(CHANNEL_IDS),
  to: z.enum(CHANNEL_IDS),
  amount: z.coerce.number().min(1, 'Enter an amount of at least $1').max(100_000_000),
});

export const simulateSchema = z
  .object({
    lookback: z.coerce.number().int().min(7).max(90).optional().default(30),
    shifts: z.array(shiftSchema).max(10, 'Simulate at most 10 shifts at once').default([]),
  })
  .superRefine((data, ctx) => {
    data.shifts.forEach((shift, index) => {
      if (shift.from === shift.to) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shifts', index, 'to'], message: 'Source and destination channels must be different' });
      }
    });
  });

export const integrationConnectSchema = z.object({
  mode: z.enum(['live', 'sandbox']).default('sandbox'),
  accountId: z.string().trim().min(1, 'Enter your ad account ID').max(120),
  accountName: z.string().trim().max(160).optional().default(''),
  autoSync: z.boolean().optional().default(false),
  credentials: z.record(z.string().max(4096)).optional().default({}),
});

export const integrationSyncSchema = z.object({
  since: z.string().trim().max(40).optional(),
  until: z.string().trim().max(40).optional(),
});

export const syncLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  provider: z.enum(['google_ads', 'meta_ads', 'csv']).optional(),
});

export const csvImportSchema = z.object({
  csv: z.string().min(1, 'Paste CSV text or choose a file').max(2_000_000, 'CSV is too large (2 MB max)'),
  createMissing: z.boolean().optional().default(true),
});

export const outboxQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(['queued', 'sent', 'failed']).optional(),
  type: z.enum(['weekly_digest', 'budget_alert', 'test', 'system']).optional(),
});

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
  search: z.string().trim().max(120).optional(),
  action: z.string().trim().max(60).optional(),
  entityType: z.string().trim().max(40).optional(),
});
