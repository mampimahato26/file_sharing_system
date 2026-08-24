const express = require('express');
const router = express.Router();
const { shareFile, revokeShare, getFileShares } = require('../controllers/shareController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/', shareFile);
router.delete('/revoke/:shareId', revokeShare);
router.get('/file/:fileId', getFileShares);

module.exports = router;
