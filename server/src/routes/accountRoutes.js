import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { teamCreateSchema, teamUpdateSchema, teamAssignSchema, profileUpdateSchema, companyUpdateSchema, preferencesUpdateSchema } from '../validators/schemas.js';
import {
  listTeam,
  createMember,
  updateMember,
  assignCampaigns,
  removeMember,
} from '../controllers/teamController.js';
import {
  listNotifications,
  markRead,
  markAllRead,
  deleteNotification,
} from '../controllers/notificationController.js';
import {
  getSettings,
  updateProfile,
  updateCompany,
  updatePreferences,
} from '../controllers/settingsController.js';

export const teamRouter = Router();
teamRouter.use(protect);
teamRouter.get('/', listTeam);
teamRouter.post('/', requireRole('admin'), validate(teamCreateSchema), createMember);
teamRouter.put('/:id', requireRole('admin'), validate(teamUpdateSchema), updateMember);
teamRouter.put('/:id/assignments', requireRole('admin'), validate(teamAssignSchema), assignCampaigns);
teamRouter.delete('/:id', requireRole('admin'), removeMember);

export const notificationRouter = Router();
notificationRouter.use(protect);
notificationRouter.get('/', listNotifications);
notificationRouter.patch('/read-all', markAllRead);
notificationRouter.patch('/:id/read', markRead);
notificationRouter.delete('/:id', deleteNotification);

export const settingsRouter = Router();
settingsRouter.use(protect);
settingsRouter.get('/', getSettings);
settingsRouter.put('/profile', validate(profileUpdateSchema), updateProfile);
settingsRouter.put('/company', requireRole('admin'), validate(companyUpdateSchema), updateCompany);
settingsRouter.put('/preferences', validate(preferencesUpdateSchema), updatePreferences);
