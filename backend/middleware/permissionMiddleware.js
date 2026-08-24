const File = require('../models/File');
const Share = require('../models/Share');

const checkFilePermission = (requiredPermission = 'read') => {
  return async (req, res, next) => {
    try {
      const fileId = req.params.fileId || req.params.id;
      
      if (!fileId) {
        return res.status(400).json({ success: false, message: 'File ID is required in request parameters' });
      }

      const file = await File.findById(fileId);
      if (!file) {
        return res.status(404).json({ success: false, message: 'File not found' });
      }

      // 1. Admin bypass
      if (req.user.role === 'admin') {
        req.file = file;
        req.filePermission = 'admin';
        return next();
      }

      // 2. Owner check
      if (file.owner.toString() === req.user._id.toString()) {
        req.file = file;
        req.filePermission = 'owner';
        return next();
      }

      // 3. Share check
      const share = await Share.findOne({ file: fileId, sharedWith: req.user._id });
      if (!share) {
        return res.status(403).json({ success: false, message: 'Access denied: File is not shared with you' });
      }

      // Enforce hierarchy of permissions
      // Hierarchy: read < write < modify
      const hasPermission = () => {
        if (requiredPermission === 'read') {
          // Any share gives read permission
          return true;
        }
        if (requiredPermission === 'write') {
          return share.permission === 'write' || share.permission === 'modify';
        }
        if (requiredPermission === 'modify') {
          return share.permission === 'modify';
        }
        return false;
      };

      if (!hasPermission()) {
        return res.status(403).json({
          success: false,
          message: `Access denied: You require '${requiredPermission}' permission, but only have '${share.permission}' access`,
        });
      }

      // Attach file and share objects to request for controllers
      req.file = file;
      req.fileShare = share;
      req.filePermission = share.permission;
      
      next();
    } catch (error) {
      console.error('Permission check error:', error.message);
      res.status(500).json({ success: false, message: 'Internal server error during permission check' });
    }
  };
};

module.exports = { checkFilePermission };
