const express = require('express');
const aiController = require('../controllers/aiController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  aiCallSummarySchema,
  aiLeadAnalysisSchema,
  aiFollowUpMessageSchema,
  aiAssistantSchema,
} = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);
router.get('/status', aiController.getStatus);
router.post('/call-summary', validate(aiCallSummarySchema), aiController.callSummary);
router.post('/lead-analysis', validate(aiLeadAnalysisSchema), aiController.leadAnalysis);
router.post('/followup-message', validate(aiFollowUpMessageSchema), aiController.followupMessage);
router.post('/assistant', validate(aiAssistantSchema), aiController.askAssistant);

module.exports = router;
