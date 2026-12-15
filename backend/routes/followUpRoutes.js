const express = require('express');
const followUpsController = require('../controllers/followUpsController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { followUpSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', followUpsController.listFollowUps);
router.post('/', validate(followUpSchema), followUpsController.createFollowUp);
router.put('/:id', validate(followUpSchema), followUpsController.updateFollowUp);

module.exports = router;
