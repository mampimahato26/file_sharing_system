const express = require('express');
const router = express.Router();
const { getTransferStats } = require('../controllers/analyticsController');
const { protect } = require('../middleware/authMiddleware');

router.get('/stats', protect, getTransferStats);

module.exports = router;
