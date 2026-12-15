const express = require('express');
const controller = require('../controllers/registrationFollowUpsController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { registrationFollowUpSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.listRegistrationFollowUps);
router.post('/', validate(registrationFollowUpSchema), controller.createRegistrationFollowUp);
router.put('/:id', validate(registrationFollowUpSchema), controller.updateRegistrationFollowUp);
router.delete('/:id', authorize('admin'), controller.deleteRegistrationFollowUp);

module.exports = router;
