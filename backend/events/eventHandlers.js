const eventService = require('./eventService');
const workerPool = require('../services/workerPool');
const File = require('../models/File');
const logger = require('../services/logger');

// Register Event Listeners
eventService.on('file:uploaded', async (eventData) => {
  const { fileId, filePath } = eventData;
  logger.info(`Event [file:uploaded] triggered for file ID: ${fileId}`);

  try {
    // 1. Queue SHA-256 computation in Worker Pool
    const result = await workerPool.runTask('hash', { filePath });
    const { hash } = result;

    // 2. Update File record in MongoDB with status completed and the hash value
    const file = await File.findById(fileId);
    if (!file) {
      logger.error(`File ID: ${fileId} not found in database for post-upload hash update.`);
      return;
    }

    file.sha256 = hash;
    file.status = 'completed';
    await file.save();

    logger.success(`File ${file.name} successfully processed with SHA-256: ${hash}`);

    // 3. Emit file:processed event
    eventService.emit('file:processed', {
      fileId,
      userId: file.owner,
      fileName: file.name,
      sha256: hash,
      size: file.size
    });

  } catch (error) {
    logger.error(`Failed to process file ID: ${fileId}:`, error.message);
    
    // Update status to failed
    try {
      await File.findByIdAndUpdate(fileId, { status: 'failed' });
    } catch (dbErr) {
      logger.error(`Failed to update status to 'failed' for file: ${fileId}`, dbErr.message);
    }

    eventService.emit('file:processing_failed', {
      fileId,
      error: error.message
    });
  }
});

eventService.on('worker:task_started', (data) => {
  logger.info(`Worker Pool Log | Worker ${data.workerId} started task: ${data.taskId}`);
});

eventService.on('worker:task_completed', (data) => {
  logger.success(`Worker Pool Log | Worker ${data.workerId} successfully finished task: ${data.taskId}`);
});

eventService.on('worker:task_failed', (data) => {
  logger.error(`Worker Pool Log | Worker ${data.workerId} failed task: ${data.taskId}. Error: ${data.error}`);
});

module.exports = eventService;
