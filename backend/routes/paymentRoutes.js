const express = require('express');
const paymentsController = require('../controllers/paymentsController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { paymentSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/', paymentsController.listPayments);
router.post('/', validate(paymentSchema), paymentsController.createPayment);

module.exports = router;
