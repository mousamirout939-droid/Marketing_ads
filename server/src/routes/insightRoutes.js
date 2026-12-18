import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { getDashboard, getAnalytics, getInsights } from '../controllers/dashboardController.js';
import { getChannels } from '../controllers/channelController.js';
import { previewReport, downloadReport } from '../controllers/reportController.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.get('/dashboard', getDashboard);
router.get('/analytics', getAnalytics);
router.get('/insights', getInsights);
router.get('/channels', getChannels);
router.get('/reports/summary', previewReport);
router.get('/reports/export', requireRole('viewer'), downloadReport);

export default router;
