const express = require('express');
const usersController = require('../controllers/usersController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createUserSchema, updateUserSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/telecallers', usersController.listTelecallers);
router.get('/', authorize('admin'), usersController.listUsers);
router.post('/', authorize('admin'), validate(createUserSchema), usersController.createUser);
router.put('/:id', authorize('admin'), validate(updateUserSchema), usersController.updateUser);

module.exports = router;
