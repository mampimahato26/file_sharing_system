const express = require('express');
const router = express.Router();
const {
  initiateUpload,
  uploadChunk,
  completeUpload,
  getUploadStatus,
  downloadFile,
  listFiles,
  deleteFile
} = require('../controllers/fileController');
const { protect } = require('../middleware/authMiddleware');
const { checkFilePermission } = require('../middleware/permissionMiddleware');

// All routes here are protected by JWT authentication
router.use(protect);

router.get('/', listFiles);
router.post('/upload/initiate', initiateUpload);
router.post('/upload/chunk', uploadChunk);
router.post('/upload/complete', completeUpload);
router.get('/upload/status/:uploadId', getUploadStatus);

// File access routes apply permission middleware before controller execution
router.get('/download/:fileId', checkFilePermission('read'), downloadFile);
router.delete('/:fileId', checkFilePermission('modify'), deleteFile);

module.exports = router;
