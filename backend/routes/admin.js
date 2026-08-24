const express = require('express');
const router = express.Router();
const { getSystemMetrics, getSystemLogs, getAllUsers, getAllFiles } = require('../controllers/adminController');
const { protect, admin } = require('../middleware/authMiddleware');

// Secure all admin routes with authentication and administrator authorization
router.use(protect, admin);

router.get('/metrics', getSystemMetrics);
router.get('/logs', getSystemLogs);
router.get('/users', getAllUsers);
router.get('/files', getAllFiles);

module.exports = router;
