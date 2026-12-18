import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { audienceCreateSchema, audienceUpdateSchema } from '../validators/schemas.js';
import { listAudiences, createAudience, updateAudience, deleteAudience } from '../controllers/audienceController.js';

const router = Router();
router.use(protect);

router.get('/', listAudiences);
router.post('/', requireRole('manager'), validate(audienceCreateSchema), createAudience);
router.put('/:id', requireRole('manager'), validate(audienceUpdateSchema), updateAudience);
router.delete('/:id', requireRole('admin'), deleteAudience);

export default router;
