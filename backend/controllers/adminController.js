const os = require('os');
const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const File = require('../models/File');
const UploadSession = require('../models/UploadSession');
const workerPool = require('../services/workerPool');
const logger = require('../services/logger');

const LOG_DIR = path.resolve(process.env.LOG_DIR || 'logs');

/**
 * Get system diagnostics and dashboard metrics
 */
exports.getSystemMetrics = async (req, res) => {
  try {
    // 1. Gather OS resources
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const cpuLoad = os.loadavg(); // Returns 1, 5, 15 minute load average array
    const cpuCount = os.cpus().length;

    // 2. Fetch db storage aggregates
    const totalUsers = await User.countDocuments();
    const totalFiles = await File.countDocuments();
    
    // Sum file storage used in Database
    const filesSizeAggregate = await File.aggregate([
      { $group: { _id: null, totalSize: { $sum: '$size' } } }
    ]);
    const totalStorageBytes = filesSizeAggregate.length > 0 ? filesSizeAggregate[0].totalSize : 0;

    // Active upload session counts
    const activeTransfers = await UploadSession.countDocuments({ status: 'pending' });

    // 3. Worker pool load balance state
    const workerStatus = workerPool.getPoolStatus();

    res.status(200).json({
      success: true,
      data: {
        system: {
          cpuLoad: Math.round((cpuLoad[0] / cpuCount) * 100) / 100 || 0.1, // percentage approximation
          cpuCount,
          totalMemory: totalMem,
          usedMemory: usedMem,
          freeMemory: freeMem,
          uptime: Math.round(os.uptime()),
        },
        database: {
          totalUsers,
          totalFiles,
          totalStorageBytes,
          activeTransfers,
        },
        workerPool: workerStatus,
      },
    });
  } catch (error) {
    logger.error('Failed to compile admin metrics:', error.message);
    res.status(500).json({ success: false, message: 'Server error compiling diagnostics' });
  }
};

/**
 * Fetch raw combined system log lines (last 100 lines)
 */
exports.getSystemLogs = async (req, res) => {
  try {
    const logType = req.query.type === 'error' ? 'errors.log' : 'combined.log';
    const logFilePath = path.join(LOG_DIR, logType);

    if (!fs.existsSync(logFilePath)) {
      return res.status(200).json({ success: true, data: ['No logs registered yet.'] });
    }

    // Read log file
    const fileContent = fs.readFileSync(logFilePath, 'utf-8');
    // Split by newlines, clean empty lines, slice last 100 entries
    const lines = fileContent
      .split('\n')
      .filter(line => line.trim() !== '')
      .slice(-100)
      .reverse(); // Newest logs first

    res.status(200).json({ success: true, data: lines });
  } catch (error) {
    logger.error('Failed to read logs for admin:', error.message);
    res.status(500).json({ success: false, message: 'Server error reading system logs' });
  }
};

/**
 * List all users (admin control)
 */
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: users });
  } catch (error) {
    logger.error('Failed to fetch user list:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching user database' });
  }
};

/**
 * List all uploaded files (admin control)
 */
exports.getAllFiles = async (req, res) => {
  try {
    const files = await File.find()
      .populate('owner', 'username email')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: files });
  } catch (error) {
    logger.error('Failed to fetch file logs:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching files catalog' });
  }
};
