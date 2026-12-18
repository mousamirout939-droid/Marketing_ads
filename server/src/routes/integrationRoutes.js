import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  integrationConnectSchema,
  integrationSyncSchema,
  syncLogQuerySchema,
  csvImportSchema,
} from '../validators/schemas.js';
import {
  getIntegrations,
  connect,
  test,
  sync,
  disconnect,
  logs,
  csvImport,
} from '../controllers/integrationController.js';

const router = Router();
router.use(protect);

const PROVIDERS = ['google_ads', 'meta_ads'];
router.param('provider', (_req, _res, next, provider) => {
  if (!PROVIDERS.includes(provider)) {
    const error = new Error('Unknown integration provider');
    error.statusCode = 400;
    return next(error);
  }
  next();
});

router.get('/', getIntegrations);
router.get('/logs', validate(syncLogQuerySchema, 'query'), logs);
router.post('/import/csv', requireRole('manager'), validate(csvImportSchema), csvImport);
router.post('/:provider/connect', requireRole('admin'), validate(integrationConnectSchema), connect);
router.post('/:provider/test', requireRole('admin'), test);
router.post('/:provider/sync', requireRole('manager'), validate(integrationSyncSchema), sync);
router.delete('/:provider', requireRole('admin'), disconnect);

export default router;
