const express = require('express');
const { authenticate, requireScopes } = require('../middleware/auth');
const jobService = require('../services/jobService');

const router = express.Router();

router.use(authenticate);

router.post('/etl', requireScopes(['policy:write']), async (req, res, next) => {
  try {
    const job = await jobService.scheduleEtlJob({ triggeredBy: req.user?.sub || 'unknown' });
    res.status(202).json(job);
  } catch (error) {
    next(error);
  }
});

router.get('/status', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const jobs = await jobService.listJobs();
    res.json({ data: jobs });
  } catch (error) {
    next(error);
  }
});

module.exports = router;