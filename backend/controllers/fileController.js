const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const UploadSession = require('../models/UploadSession');
const File = require('../models/File');
const Share = require('../models/Share');
const TransferLog = require('../models/TransferLog');
const logger = require('../services/logger');
const eventService = require('../events/eventService');

const TEMP_DIR = path.resolve(process.env.TEMP_DIR || 'storage/temp_chunks');
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'storage/uploads');

/**
 * Step 1: Initiate Chunked Upload
 */
exports.initiateUpload = async (req, res) => {
  try {
    const { fileName, fileSize, fileType } = req.body;
    
    if (!fileName || !fileSize) {
      return res.status(400).json({ success: false, message: 'File name and size are required' });
    }

    const uploadId = crypto.randomUUID();
    const chunkSize = 2 * 1024 * 1024; // 2MB standard chunk size
    const totalChunks = Math.ceil(fileSize / chunkSize);

    // Create session in database
    const session = await UploadSession.create({
      uploadId,
      fileName,
      fileSize,
      fileType: fileType || 'application/octet-stream',
      totalChunks,
      uploadedChunks: [],
      owner: req.user._id,
      status: 'pending',
    });

    // Create temp directory for upload chunks
    const sessionTempDir = path.join(TEMP_DIR, uploadId);
    if (!fs.existsSync(sessionTempDir)) {
      fs.mkdirSync(sessionTempDir, { recursive: true });
    }

    logger.info(`Upload session initiated: ${uploadId} for ${fileName} (${fileSize} bytes)`);
    
    res.status(201).json({
      success: true,
      data: {
        uploadId,
        chunkSize,
        totalChunks,
        fileName,
      },
    });
  } catch (error) {
    logger.error('Failed to initiate upload:', error.message);
    res.status(500).json({ success: false, message: 'Server error during upload initiation' });
  }
};

/**
 * Step 2: Upload File Chunk
 */
exports.uploadChunk = async (req, res) => {
  try {
    const uploadId = req.headers['x-upload-id'] || req.query.uploadId;
    const chunkIndex = parseInt(req.headers['x-chunk-index'] || req.query.chunkIndex, 10);

    if (!uploadId || isNaN(chunkIndex)) {
      return res.status(400).json({ success: false, message: 'Missing uploadId or invalid chunkIndex' });
    }

    const session = await UploadSession.findOne({ uploadId, owner: req.user._id });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Upload session not found or access denied' });
    }

    // Check if chunk already uploaded (support resuming from failure)
    if (session.uploadedChunks.includes(chunkIndex)) {
      return res.status(200).json({ success: true, message: `Chunk ${chunkIndex} already uploaded (skipped)` });
    }

    const chunkPath = path.join(TEMP_DIR, uploadId, chunkIndex.toString());
    const writeStream = fs.createWriteStream(chunkPath);

    // Stream the incoming chunk request directly to the local folder (zero-copy memory allocation)
    req.pipe(writeStream);

    writeStream.on('finish', async () => {
      try {
        // Record successful chunk upload
        const updatedSession = await UploadSession.findOneAndUpdate(
          { uploadId },
          { $addToSet: { uploadedChunks: chunkIndex } },
          { new: true }
        );

        const progressPercent = Math.min(
          Math.round((updatedSession.uploadedChunks.length / updatedSession.totalChunks) * 100),
          100
        );

        // Notify client of chunk upload progress in real-time
        eventService.emit('upload:chunk_uploaded', {
          uploadId,
          chunkIndex,
          totalChunks: updatedSession.totalChunks,
          progress: progressPercent,
          userId: req.user._id
        });

        res.status(200).json({ success: true, message: `Chunk ${chunkIndex} uploaded successfully` });
      } catch (err) {
        logger.error(`Error saving chunk index ${chunkIndex} metadata:`, err.message);
        res.status(500).json({ success: false, message: 'Server error saving chunk' });
      }
    });

    writeStream.on('error', (err) => {
      logger.error(`Stream error writing chunk ${chunkIndex}:`, err.message);
      res.status(500).json({ success: false, message: 'File writing error' });
    });

  } catch (error) {
    logger.error('Failed to upload chunk:', error.message);
    res.status(500).json({ success: false, message: 'Server error during chunk upload' });
  }
};

/**
 * Step 3: Complete Chunked Upload (Merge chunks)
 */
exports.completeUpload = async (req, res) => {
  const startTimes = process.hrtime();
  try {
    const { uploadId } = req.body;

    if (!uploadId) {
      return res.status(400).json({ success: false, message: 'Upload ID is required' });
    }

    const session = await UploadSession.findOne({ uploadId, owner: req.user._id });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Upload session not found' });
    }

    const sessionTempDir = path.join(TEMP_DIR, uploadId);
    
    // Validate chunk completeness
    if (session.uploadedChunks.length < session.totalChunks) {
      return res.status(400).json({
        success: false,
        message: `Upload incomplete. Uploaded chunks: ${session.uploadedChunks.length}/${session.totalChunks}`,
      });
    }

    // Merge logic
    const sanitizedFileName = session.fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    const diskFileName = `${uploadId}_${sanitizedFileName}`;
    const destinationPath = path.join(UPLOAD_DIR, diskFileName);

    const destStream = fs.createWriteStream(destinationPath);

    logger.info(`Merging chunks for session: ${uploadId} into final file: ${destinationPath}`);

    const mergeChunks = (index) => {
      if (index === session.totalChunks) {
        destStream.end();
        return;
      }

      const chunkPath = path.join(sessionTempDir, index.toString());
      if (!fs.existsSync(chunkPath)) {
        destStream.destroy(new Error(`Missing chunk file at index: ${index}`));
        return;
      }

      const readStream = fs.createReadStream(chunkPath);
      readStream.pipe(destStream, { end: false });

      readStream.on('end', () => {
        // Recurse to append next chunk
        mergeChunks(index + 1);
      });

      readStream.on('error', (err) => {
        destStream.destroy(err);
      });
    };

    // Kick off sequential stream merge
    mergeChunks(0);

    destStream.on('finish', async () => {
      try {
        // Clean up temp chunk directory
        fs.rmSync(sessionTempDir, { recursive: true, force: true });

        session.status = 'completed';
        await session.save();

        // Create file record
        const file = await File.create({
          name: session.fileName,
          fileNameOnDisk: diskFileName,
          size: session.fileSize,
          type: session.fileType,
          path: destinationPath,
          owner: req.user._id,
          status: 'processing', // Will trigger worker logic to verify hash and set to 'completed'
        });

        // Trigger asynchronous validation event
        eventService.emit('file:uploaded', {
          fileId: file._id,
          filePath: destinationPath,
          userId: req.user._id
        });

        // Compute upload transfer metrics (for logs and Analytics charts)
        const diff = process.hrtime(startTimes);
        const durationSec = diff[0] + diff[1] / 1e9 || 0.1;
        const uploadSpeed = Math.round(session.fileSize / durationSec); // Bytes/sec

        await TransferLog.create({
          user: req.user._id,
          file: file._id,
          fileName: file.name,
          fileSize: file.size,
          type: 'upload',
          speed: uploadSpeed,
          duration: Math.round(durationSec * 100) / 100,
          status: 'success',
        });

        logger.success(`Upload session merged successfully: ${uploadId}. File saved as: ${file.name}`);
        res.status(200).json({ success: true, data: file });
      } catch (err) {
        logger.error(`Error finishing merging session ${uploadId}:`, err.message);
        res.status(500).json({ success: false, message: 'Error finalising file upload' });
      }
    });

    destStream.on('error', (err) => {
      logger.error(`Merge stream error for session ${uploadId}:`, err.message);
      res.status(500).json({ success: false, message: 'Server error during chunk merging' });
    });

  } catch (error) {
    logger.error('Failed to complete upload:', error.message);
    res.status(500).json({ success: false, message: 'Server error merging file' });
  }
};

/**
 * Get Resumable Upload Status
 */
exports.getUploadStatus = async (req, res) => {
  try {
    const { uploadId } = req.params;
    const session = await UploadSession.findOne({ uploadId, owner: req.user._id });
    
    if (!session) {
      return res.status(404).json({ success: false, message: 'Upload session not found' });
    }

    res.status(200).json({
      success: true,
      data: {
        uploadId: session.uploadId,
        fileName: session.fileName,
        fileSize: session.fileSize,
        totalChunks: session.totalChunks,
        uploadedChunks: session.uploadedChunks,
        status: session.status,
      },
    });
  } catch (error) {
    logger.error('Get upload status error:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching status' });
  }
};

/**
 * Resumable File Download with HTTP Range Requests
 */
exports.downloadFile = async (req, res) => {
  const startTime = process.hrtime();
  try {
    const file = req.file; // Populated by permissionMiddleware
    const filePath = file.path;

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Physical file not found on disk storage' });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    logger.info(`File Download: ${file.name} (Size: ${fileSize} bytes) requested by User: ${req.user.username}`);

    if (range) {
      // Parse Range Header, e.g.: "bytes=100-1000"
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize || end >= fileSize) {
        res.status(416).set({
          'Content-Range': `bytes */${fileSize}`,
        });
        return res.status(416).end();
      }

      const chunksize = (end - start) + 1;
      const readStream = fs.createReadStream(filePath, { start, end });

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': file.type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${file.name}"`,
      });

      // Stream the range chunk directly to the response
      readStream.pipe(res);

      readStream.on('end', async () => {
        const diff = process.hrtime(startTime);
        const durationSec = diff[0] + diff[1] / 1e9 || 0.1;
        const speed = Math.round(chunksize / durationSec);
        
        // Log partial transfer speed
        await TransferLog.create({
          user: req.user._id,
          file: file._id,
          fileName: file.name,
          fileSize: chunksize,
          type: 'download',
          speed,
          duration: Math.round(durationSec * 100) / 100,
          status: 'success',
        });
      });

      readStream.on('error', (err) => {
        logger.error(`Error streaming download chunk range:`, err.message);
        if (!res.headersSent) {
          res.status(500).end();
        }
      });

    } else {
      // Standard full-file download stream
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': file.type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${file.name}"`,
      });

      const readStream = fs.createReadStream(filePath);
      readStream.pipe(res);

      readStream.on('end', async () => {
        const diff = process.hrtime(startTime);
        const durationSec = diff[0] + diff[1] / 1e9 || 0.1;
        const speed = Math.round(fileSize / durationSec);

        await TransferLog.create({
          user: req.user._id,
          file: file._id,
          fileName: file.name,
          fileSize,
          type: 'download',
          speed,
          duration: Math.round(durationSec * 100) / 100,
          status: 'success',
        });
      });

      readStream.on('error', (err) => {
        logger.error(`Error streaming full file download:`, err.message);
        if (!res.headersSent) {
          res.status(500).end();
        }
      });
    }

  } catch (error) {
    logger.error('Download file error:', error.message);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Server error during file download' });
    }
  }
};

/**
 * List Own and Shared Files
 */
exports.listFiles = async (req, res) => {
  try {
    // 1. Get files owned by the user
    const ownFiles = await File.find({ owner: req.user._id }).sort({ createdAt: -1 });

    // 2. Get files shared with the user
    const sharedRecords = await Share.find({ sharedWith: req.user._id })
      .populate({
        path: 'file',
        populate: { path: 'owner', select: 'username email' }
      })
      .populate('sharedBy', 'username email');

    // Format shared files list with permissions details
    const sharedFiles = sharedRecords
      .filter(record => record.file !== null) // filter out deleted files
      .map(record => ({
        _id: record.file._id,
        name: record.file.name,
        size: record.file.size,
        type: record.file.type,
        sha256: record.file.sha256,
        status: record.file.status,
        owner: record.file.owner,
        permission: record.permission, // Include share permission ['read', 'write', 'modify']
        sharedBy: record.sharedBy.username,
        shareId: record._id,
        createdAt: record.file.createdAt,
      }));

    res.status(200).json({
      success: true,
      data: {
        ownFiles,
        sharedFiles,
      },
    });
  } catch (error) {
    logger.error('List files error:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching files' });
  }
};

/**
 * Delete File
 */
exports.deleteFile = async (req, res) => {
  try {
    const file = req.file; // Populated by permissionMiddleware

    // Verify deletion authorization: Only file owner or admin can completely delete a file
    const isOwner = file.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    const hasModifyRight = req.filePermission === 'modify';

    if (!isOwner && !isAdmin && !hasModifyRight) {
      return res.status(403).json({ success: false, message: 'Unauthorized. Only the owner or modifier can delete this file' });
    }

    // 1. Delete physical file on disk
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
      logger.info(`Deleted physical file from disk: ${file.path}`);
    }

    // 2. Delete database File model
    await File.findByIdAndDelete(file._id);

    // 3. Clean up outstanding Share configurations for this file
    await Share.deleteMany({ file: file._id });

    logger.success(`File and shares deleted successfully: ${file.name}`);
    
    res.status(200).json({
      success: true,
      message: 'File deleted successfully',
    });
  } catch (error) {
    logger.error('Delete file error:', error.message);
    res.status(500).json({ success: false, message: 'Server error during file deletion' });
  }
};
