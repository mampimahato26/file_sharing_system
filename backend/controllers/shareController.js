const Share = require('../models/Share');
const File = require('../models/File');
const User = require('../models/User');
const logger = require('../services/logger');
const eventService = require('../events/eventService');

/**
 * Share a file with another user
 */
exports.shareFile = async (req, res) => {
  try {
    const { fileId, targetUserEmailOrUsername, permission } = req.body;

    if (!fileId || !targetUserEmailOrUsername) {
      return res.status(400).json({ success: false, message: 'File ID and target user email or username are required' });
    }

    const permissionLevel = permission || 'read';
    if (!['read', 'write', 'modify'].includes(permissionLevel)) {
      return res.status(400).json({ success: false, message: 'Invalid permission level' });
    }

    // 1. Verify file exists
    const file = await File.findById(fileId);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    // 2. Authorize sharing: Only owner or admin can share file
    const isOwner = file.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Unauthorized. Only the file owner can share this file' });
    }

    // 3. Find target user
    const targetUser = await User.findOne({
      $or: [
        { email: targetUserEmailOrUsername.toLowerCase() },
        { username: targetUserEmailOrUsername }
      ]
    });

    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Target user not found' });
    }

    // Don't share with yourself
    if (targetUser._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot share files with yourself' });
    }

    // 4. Check if share configuration already exists
    let share = await Share.findOne({ file: fileId, sharedWith: targetUser._id });
    if (share) {
      // Update existing share permission
      share.permission = permissionLevel;
      await share.save();
      logger.info(`Updated share configuration for ${file.name} to ${targetUser.username}: ${permissionLevel}`);
    } else {
      // Create new share config
      share = await Share.create({
        file: fileId,
        sharedBy: req.user._id,
        sharedWith: targetUser._id,
        permission: permissionLevel,
      });
      logger.success(`Shared file ${file.name} with ${targetUser.username} (${permissionLevel})`);
    }

    // Real-time notification hook (emitted to the global EventBus to update Socket.IO)
    eventService.emit('file:shared', {
      fileId: file._id,
      fileName: file.name,
      sharedWithId: targetUser._id,
      sharedByName: req.user.username,
      permission: permissionLevel
    });

    res.status(200).json({
      success: true,
      message: `File shared with ${targetUser.username} successfully`,
      data: share,
    });
  } catch (error) {
    logger.error('Failed to share file:', error.message);
    res.status(500).json({ success: false, message: 'Server error during file sharing' });
  }
};

/**
 * Revoke file sharing rights
 */
exports.revokeShare = async (req, res) => {
  try {
    const { shareId } = req.params;

    const share = await Share.findById(shareId).populate('file');
    if (!share) {
      return res.status(404).json({ success: false, message: 'Share configuration not found' });
    }

    // Verify revoking rights: Only owner of the file, target shared user (self-revoke), or admin
    const isOwner = share.file.owner.toString() === req.user._id.toString();
    const isSelfRevoke = share.sharedWith.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isSelfRevoke && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Unauthorized. You cannot revoke this share' });
    }

    await Share.findByIdAndDelete(shareId);
    logger.info(`Revoked share configuration ID: ${shareId}`);

    eventService.emit('file:share_revoked', {
      fileId: share.file._id,
      sharedWithId: share.sharedWith
    });

    res.status(200).json({ success: true, message: 'Share revoked successfully' });
  } catch (error) {
    logger.error('Failed to revoke share:', error.message);
    res.status(500).json({ success: false, message: 'Server error revoking share' });
  }
};

/**
 * Get all active share entries for a specific file
 */
exports.getFileShares = async (req, res) => {
  try {
    const { fileId } = req.params;

    const file = await File.findById(fileId);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }

    // Only file owner or admin can view file sharing registry
    const isOwner = file.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }

    const shares = await Share.find({ file: fileId })
      .populate('sharedWith', 'username email')
      .select('-file');

    res.status(200).json({ success: true, data: shares });
  } catch (error) {
    logger.error('Failed to fetch file shares:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching file shares' });
  }
};
