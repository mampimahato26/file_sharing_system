const TransferLog = require('../models/TransferLog');
const File = require('../models/File');
const logger = require('../services/logger');

/**
 * Get transfer speed, volume, and worker utilization analytics
 */
exports.getTransferStats = async (req, res) => {
  try {
    const userId = req.user._id;
    const isAdmin = req.user.role === 'admin';

    // Query filters: Admins see global metrics, users see their own metrics
    const filter = isAdmin ? {} : { user: userId };

    // 1. Core aggregates (Total files, volumes)
    const logs = await TransferLog.find(filter).sort({ createdAt: 1 });

    const totalTransfers = logs.length;
    let totalUploadedSize = 0;
    let totalDownloadedSize = 0;
    let uploadSuccessCount = 0;
    let uploadFailedCount = 0;
    let downloadSuccessCount = 0;
    let downloadFailedCount = 0;

    const recentSpeeds = {
      upload: [],
      download: []
    };

    logs.forEach(log => {
      if (log.type === 'upload') {
        if (log.status === 'success') {
          totalUploadedSize += log.fileSize;
          uploadSuccessCount++;
          // Save speeds in MB/s or KB/s
          recentSpeeds.upload.push({
            speedKB: Math.round(log.speed / 1024),
            timestamp: log.createdAt,
            fileName: log.fileName
          });
        } else {
          uploadFailedCount++;
        }
      } else if (log.type === 'download') {
        if (log.status === 'success') {
          totalDownloadedSize += log.fileSize;
          downloadSuccessCount++;
          recentSpeeds.download.push({
            speedKB: Math.round(log.speed / 1024),
            timestamp: log.createdAt,
            fileName: log.fileName
          });
        } else {
          downloadFailedCount++;
        }
      }
    });

    // 2. Fetch File Type Category distribution (for Pie charts)
    const fileFilter = isAdmin ? {} : { owner: userId };
    const files = await File.find(fileFilter);
    const fileCategories = {
      images: 0,
      documents: 0,
      audioVideo: 0,
      compressed: 0,
      others: 0
    };

    files.forEach(file => {
      const mime = (file.type || '').toLowerCase();
      if (mime.includes('image')) {
        fileCategories.images++;
      } else if (mime.includes('pdf') || mime.includes('word') || mime.includes('text') || mime.includes('document') || mime.includes('sheet')) {
        fileCategories.documents++;
      } else if (mime.includes('video') || mime.includes('audio') || mime.includes('mp4') || mime.includes('mp3')) {
        fileCategories.audioVideo++;
      } else if (mime.includes('zip') || mime.includes('tar') || mime.includes('gzip') || mime.includes('rar') || mime.includes('7z')) {
        fileCategories.compressed++;
      } else {
        fileCategories.others++;
      }
    });

    // Take last 15 transfers for timeline graphing to avoid cluttering the charts
    const speedTimeline = {
      uploads: recentSpeeds.upload.slice(-15),
      downloads: recentSpeeds.download.slice(-15)
    };

    res.status(200).json({
      success: true,
      data: {
        totals: {
          transfers: totalTransfers,
          uploadedVolume: totalUploadedSize,
          downloadedVolume: totalDownloadedSize,
          successRatio: totalTransfers > 0 ? Math.round(((uploadSuccessCount + downloadSuccessCount) / totalTransfers) * 100) : 100
        },
        ratios: {
          uploadSuccess: uploadSuccessCount,
          uploadFailed: uploadFailedCount,
          downloadSuccess: downloadSuccessCount,
          downloadFailed: downloadFailedCount
        },
        fileCategories,
        speedTimeline
      }
    });
  } catch (error) {
    logger.error('Failed to compile transfer statistics:', error.message);
    res.status(500).json({ success: false, message: 'Server error compiling transfer analytics' });
  }
};
