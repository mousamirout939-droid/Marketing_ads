import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { budgetCreateSchema, budgetUpdateSchema } from '../validators/schemas.js';
import {
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
  runBudgetAlerts,
  getBudgetChart,
} from '../controllers/budgetController.js';

const router = Router();
router.use(protect);

router.get('/', listBudgets);
router.get('/chart', getBudgetChart);
router.post('/check-alerts', runBudgetAlerts);
router.post('/', requireRole('manager'), validate(budgetCreateSchema), createBudget);
router.put('/:id', requireRole('manager'), validate(budgetUpdateSchema), updateBudget);
router.delete('/:id', requireRole('admin'), deleteBudget);

export default router;
