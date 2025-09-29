const express = require('express');
const groupService = require('../../services/guardian/groupService');
const userService = require('../../services/guardian/userService');
const policyService = require('../../services/guardian/policyService');
const customCategoryService = require('../../services/guardian/customCategoryService');
const logService = require('../../services/guardian/logService');

const router = express.Router();

router.get('/groups', async (req, res, next) => {
  try {
    const groups = await groupService.listGroups();
    res.json(groups);
  } catch (error) {
    next(error);
  }
});

router.post('/groups', async (req, res, next) => {
  try {
    const group = await groupService.createGroup(req.body);
    res.status(201).json(group);
  } catch (error) {
    next(error);
  }
});

router.patch('/groups/:id', async (req, res, next) => {
  try {
    const group = await groupService.updateGroup(req.params.id, req.body);
    res.json(group);
  } catch (error) {
    next(error);
  }
});

router.delete('/groups/:id', async (req, res, next) => {
  try {
    const result = await groupService.deleteGroup(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const users = await userService.listUsers();
    res.json(users);
  } catch (error) {
    next(error);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const user = await userService.createUser(req.body);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id);
    res.json(user);
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const user = await userService.updateUser(req.params.id, req.body);
    res.json(user);
  } catch (error) {
    next(error);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const result = await userService.deleteUser(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/policies', async (req, res, next) => {
  try {
    const policies = await policyService.listPolicies();
    res.json(policies);
  } catch (error) {
    next(error);
  }
});

router.post('/policies', async (req, res, next) => {
  try {
    const policy = await policyService.createPolicy(req.body);
    res.status(201).json(policy);
  } catch (error) {
    next(error);
  }
});

router.patch('/policies/:id', async (req, res, next) => {
  try {
    const policy = await policyService.updatePolicy(req.params.id, req.body);
    res.json(policy);
  } catch (error) {
    next(error);
  }
});

router.delete('/policies/:id', async (req, res, next) => {
  try {
    const result = await policyService.deletePolicy(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/custom-categories', async (req, res, next) => {
  try {
    const categories = await customCategoryService.listCustomCategories();
    res.json(categories);
  } catch (error) {
    next(error);
  }
});

router.post('/custom-categories', async (req, res, next) => {
  try {
    const category = await customCategoryService.createCustomCategory(req.body);
    res.status(201).json(category);
  } catch (error) {
    next(error);
  }
});

router.get('/custom-categories/:slug', async (req, res, next) => {
  try {
    const category = await customCategoryService.getCustomCategory(req.params.slug);
    res.json(category);
  } catch (error) {
    next(error);
  }
});

router.patch('/custom-categories/:slug', async (req, res, next) => {
  try {
    const category = await customCategoryService.updateCustomCategory(req.params.slug, req.body);
    res.json(category);
  } catch (error) {
    next(error);
  }
});

router.delete('/custom-categories/:slug', async (req, res, next) => {
  try {
    const result = await customCategoryService.deleteCustomCategory(req.params.slug);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/logs', async (req, res, next) => {
  try {
    const { limit, offset, from, to, user_id: userId, action, search } = req.query;
    const logs = await logService.listLogs({
      limit: limit ? Number(limit) : 100,
      offset: offset ? Number(offset) : 0,
      from,
      to,
      user_id: userId,
      action,
      search
    });
    res.json(logs);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
