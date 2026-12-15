const express = require('express');
const callsController = require('../controllers/callsController');

const router = express.Router();

// Public webhook endpoint validated by provider signature header inside controller
router.post('/webhook/:provider', callsController.handleTelephonyWebhook);

module.exports = router;
