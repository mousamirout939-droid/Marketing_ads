import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  leadCreateSchema,
  leadUpdateSchema,
  leadStatusSchema,
  leadAssignSchema,
  leadConvertSchema,
  leadQuerySchema,
} from '../validators/schemas.js';
import {
  listLeads,
  getLead,
  createLead,
  updateLead,
  updateLeadStatus,
  assignLead,
  convertLead,
  deleteLead,
} from '../controllers/leadController.js';

const router = Router();
router.use(protect);

router.get('/', validate(leadQuerySchema, 'query'), listLeads);
router.get('/:id', getLead);
router.post('/', requireRole('manager'), validate(leadCreateSchema), createLead);
router.put('/:id', requireRole('manager'), validate(leadUpdateSchema), updateLead);
router.patch('/:id/status', requireRole('manager'), validate(leadStatusSchema), updateLeadStatus);
router.patch('/:id/assign', requireRole('manager'), validate(leadAssignSchema), assignLead);
router.post('/:id/convert', requireRole('manager'), validate(leadConvertSchema), convertLead);
router.delete('/:id', requireRole('admin'), deleteLead);

export default router;
