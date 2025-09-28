const express = require('express');
const { authenticate, requireScopes } = require('../middleware/auth');
const auditService = require('../services/auditService');

const router = express.Router();

router.use(authenticate);

router.get('/top-blocked', requireScopes(['audit:read']), async (req, res, next) => {
  try {
    const rawLimit = req.query.limit ? Number(req.query.limit) : 10;
    const limit = Number.isNaN(rawLimit) ? 10 : Math.max(1, Math.min(rawLimit, 100));
    const data = await auditService.topBlocked(limit);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;