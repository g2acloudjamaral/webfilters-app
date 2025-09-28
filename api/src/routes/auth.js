const express = require('express');
const authService = require('../services/authService');

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post('/token', async (req, res, next) => {
  try {
    const { api_key: apiKey } = req.body;
    const result = await authService.exchangeApiKey(apiKey);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;