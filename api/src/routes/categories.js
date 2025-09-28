const express = require('express');
const { authenticate, requireScopes } = require('../middleware/auth');
const categoryService = require('../services/categoryService');

const router = express.Router();

router.use(authenticate);

router.get('/', requireScopes(['clients:read']), async (req, res, next) => {
  try {
    const categories = await categoryService.listCategories();
    res.json({ data: categories });
  } catch (error) {
    next(error);
  }
});

module.exports = router;