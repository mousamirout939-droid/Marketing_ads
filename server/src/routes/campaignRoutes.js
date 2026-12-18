import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  campaignCreateSchema,
  campaignUpdateSchema,
  campaignStatusSchema,
  campaignQuerySchema,
} from '../validators/schemas.js';
import {
  listCampaigns,
  getCampaign,
  createCampaign,
  updateCampaign,
  updateCampaignStatus,
  deleteCampaign,
  compareCampaigns,
} from '../controllers/campaignController.js';

const router = Router();
router.use(protect);

router.get('/', validate(campaignQuerySchema, 'query'), listCampaigns);
router.get('/compare', compareCampaigns);
router.get('/:id', getCampaign);
router.post('/', requireRole('manager'), validate(campaignCreateSchema), createCampaign);
router.put('/:id', requireRole('manager'), validate(campaignUpdateSchema), updateCampaign);
router.patch('/:id/status', requireRole('manager'), validate(campaignStatusSchema), updateCampaignStatus);
router.delete('/:id', requireRole('admin'), deleteCampaign);

export default router;
