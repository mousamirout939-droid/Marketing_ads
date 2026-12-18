import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { forecastQuerySchema, simulateSchema } from '../validators/schemas.js';
import { forecast, simulate, applyShift } from '../controllers/forecastController.js';

const router = Router();
router.use(protect);

router.get('/', validate(forecastQuerySchema, 'query'), forecast);
router.post('/simulate', validate(simulateSchema), simulate);
router.post('/apply', requireRole('manager'), validate(simulateSchema), applyShift);

export default router;
