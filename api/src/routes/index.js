const express = require('express');
const authRoutes = require('./auth');
const clientRoutes = require('./clients');
const categoryRoutes = require('./categories');
const metricsRoutes = require('./metrics');
const jobsRoutes = require('./jobs');
const guardianRoutes = require('./guardian');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/clients', clientRoutes);
router.use('/categories', categoryRoutes);
router.use('/metrics', metricsRoutes);
router.use('/jobs', jobsRoutes);
router.use('/guardian', guardianRoutes);

module.exports = router;
