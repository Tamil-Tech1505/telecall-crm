const express = require('express');
const rateLimit = require('express-rate-limit');
const publicController = require('../controllers/publicController');

const router = express.Router();

const publicRegLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many registration submissions. Please try again later.' },
});

router.get('/courses', publicController.listPublicCourses);
router.post('/registrations', publicRegLimiter, publicController.submitPublicRegistration);

module.exports = router;
