import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { outboxQuerySchema, activityQuerySchema } from '../validators/schemas.js';
import {
  listOutbox,
  sendTestEmail,
  queueDigest,
  processQueue,
  retryEmail,
} from '../controllers/outboxController.js';
import { listActivity } from '../controllers/activityController.js';

export const outboxRouter = Router();
outboxRouter.use(protect);
outboxRouter.get('/', validate(outboxQuerySchema, 'query'), listOutbox);
outboxRouter.post('/test', requireRole('admin'), sendTestEmail);
outboxRouter.post('/digest', requireRole('admin'), queueDigest);
outboxRouter.post('/process', requireRole('admin'), processQueue);
outboxRouter.post('/:id/retry', requireRole('admin'), retryEmail);

export const activityRouter = Router();
activityRouter.use(protect);
activityRouter.get('/', validate(activityQuerySchema, 'query'), listActivity);
