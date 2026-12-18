import {
  listIntegrations,
  connectIntegration,
  testIntegration,
  syncIntegration,
  disconnectIntegration,
  listSyncLogs,
  importCsv,
} from '../services/integrationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getIntegrations = asyncHandler(async (req, res) => {
  const data = await listIntegrations(req.workspaceId);
  res.json({ success: true, ...data });
});

export const connect = asyncHandler(async (req, res) => {
  const result = await connectIntegration({
    workspaceId: req.workspaceId,
    provider: req.params.provider,
    ...req.body,
    actor: req.user,
    ip: req.ip || '',
  });
  res.json({ success: true, ...result });
});

export const test = asyncHandler(async (req, res) => {
  const result = await testIntegration({ workspaceId: req.workspaceId, provider: req.params.provider, actor: req.user, ip: req.ip || '' });
  res.json({ success: true, ...result });
});

export const sync = asyncHandler(async (req, res) => {
  const result = await syncIntegration({
    workspaceId: req.workspaceId,
    provider: req.params.provider,
    since: req.body.since,
    until: req.body.until,
    actor: req.user,
    ip: req.ip || '',
    trigger: 'manual',
  });
  res.json({ success: true, ...result });
});

export const disconnect = asyncHandler(async (req, res) => {
  const result = await disconnectIntegration({ workspaceId: req.workspaceId, provider: req.params.provider, actor: req.user, ip: req.ip || '' });
  res.json({ success: true, ...result });
});

export const logs = asyncHandler(async (req, res) => {
  const data = await listSyncLogs(req.workspaceId, req.validatedQuery || req.query);
  res.json({ success: true, ...data });
});

export const csvImport = asyncHandler(async (req, res) => {
  const data = await importCsv({
    workspaceId: req.workspaceId,
    csv: req.body.csv,
    createMissing: req.body.createMissing,
    actor: req.user,
    ip: req.ip || '',
  });
  res.json({ success: true, ...data });
});
