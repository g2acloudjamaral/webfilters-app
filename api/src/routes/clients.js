const express = require('express');
const { authenticate, requireScopes } = require('../middleware/auth');
const clientService = require('../services/clientService');
const ipService = require('../services/ipService');
const categoryService = require('../services/categoryService');
const overrideService = require('../services/overrideService');
const auditService = require('../services/auditService');

const router = express.Router();

router.use(authenticate);

router.get('/', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const { status } = req.query;
    const clients = await clientService.listClients({ status });
    res.json({ data: clients });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireScopes(['clients:write']), async (req, res, next) => {
  try {
    const client = await clientService.createClient(req.body || {});
    res.status(201).json(client);
  } catch (error) {
    next(error);
  }
});

router.get('/:clientId', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const data = await clientService.getClientDetails(req.params.clientId);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.patch('/:clientId', requireScopes(['clients:write']), async (req, res, next) => {
  try {
    const data = await clientService.updateClient(req.params.clientId, req.body || {});
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.delete('/:clientId', requireScopes(['clients:write']), async (req, res, next) => {
  try {
    const data = await clientService.deleteClient(req.params.clientId);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.post('/:clientId/users', requireScopes(['clients:write']), async (req, res, next) => {
  try {
    const data = await clientService.createClientUser(req.params.clientId, req.body || {});
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
});

router.delete('/:clientId/users/:userId', requireScopes(['clients:write']), async (req, res, next) => {
  try {
    await clientService.deleteClientUser(req.params.clientId, req.params.userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

router.post('/:clientId/ips', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const data = await ipService.createClientIp(req.params.clientId, req.body || {});
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
});

router.get('/:clientId/ips', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const data = await ipService.listClientIps(req.params.clientId);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.patch('/:clientId/ips/:ipId', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const data = await ipService.updateClientIp(req.params.clientId, req.params.ipId, req.body || {});
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.delete('/:clientId/ips/:ipId', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const data = await ipService.deleteClientIp(req.params.clientId, req.params.ipId);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.post('/:clientId/ips/:ipId/sync', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    await ipService.syncClientIp(req.params.clientId);
    res.status(202).json({ status: 'sync_queued' });
  } catch (error) {
    next(error);
  }
});

router.patch('/:clientId/categories', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const overrides = Array.isArray(req.body?.overrides) ? req.body.overrides : [];
    await categoryService.updateClientCategories(req.params.clientId, overrides);
    res.status(202).json({ status: 'updated' });
  } catch (error) {
    next(error);
  }
});

router.get('/:clientId/categories', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const data = await categoryService.getClientCategories(req.params.clientId);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.post('/:clientId/overrides', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const items = Array.isArray(req.body) ? req.body : req.body?.overrides;
    await overrideService.createOverrides(req.params.clientId, items || []);
    res.status(202).json({ status: 'updated' });
  } catch (error) {
    next(error);
  }
});

router.get('/:clientId/overrides', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const { action, client_ip_id: clientIpId } = req.query;
    const data = await overrideService.listOverrides(req.params.clientId, { action, client_ip_id: clientIpId });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:clientId/overrides/:overrideId', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    await overrideService.deleteOverride(req.params.clientId, req.params.overrideId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

router.get('/:clientId/audit', requireScopes(['audit:read']), async (req, res, next) => {
  try {
    const data = await auditService.listAuditEntries(req.params.clientId, req.query || {});
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;