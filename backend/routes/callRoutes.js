const express = require('express');
const callsController = require('../controllers/callsController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { uploadRecording } = require('../middleware/upload');
const { createCallSchema, initiateCallSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/config', callsController.getTelephonyConfig);
router.get('/lookup', callsController.lookupCaller);
router.get('/', callsController.listCalls);
router.post('/', validate(createCallSchema), callsController.createCall);
router.post('/initiate', validate(initiateCallSchema), callsController.initiateCall);
router.post('/:id/recording', uploadRecording.single('recording'), callsController.uploadCallRecording);
router.get('/:id/recording', callsController.streamCallRecording);
router.get('/:id', callsController.getCall);

module.exports = router;
