const express = require('express');
const registrationsController = require('../controllers/registrationsController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { registrationSchema, updateRegistrationSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', registrationsController.listRegistrations);
router.post('/', validate(registrationSchema), registrationsController.createRegistration);
router.get('/:id', registrationsController.getRegistration);
router.put('/:id', validate(updateRegistrationSchema), registrationsController.updateRegistration);

module.exports = router;
