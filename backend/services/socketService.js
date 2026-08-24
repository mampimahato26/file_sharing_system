const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const eventService = require('../events/eventService');
const logger = require('./logger');

class SocketService {
  constructor() {
    this.io = null;
  }

  initialize(httpServer) {
    logger.info('Initializing Socket.IO Service...');
    
    this.io = new Server(httpServer, {
      cors: {
        origin: '*', // Allow all origins for development/testing
        methods: ['GET', 'POST']
      }
    });

    // Authentication middleware for Socket.IO
    this.io.use((socket, next) => {
      const token = socket.handshake.auth.token || socket.handshake.query.token;

      if (!token) {
        logger.warn('Socket connection rejected: No authentication token provided');
        return next(new Error('Authentication error: Token required'));
      }

      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_key_viva_project_2026');
        socket.userId = decoded.id;
        
        // Pass socket details derived from verification step
        next();
      } catch (err) {
        logger.error('Socket authentication failed:', err.message);
        return next(new Error('Authentication error: Token invalid'));
      }
    });

    this.io.on('connection', (socket) => {
      const userId = socket.userId;
      
      // Join a private room corresponding to the User's ID
      socket.join(userId.toString());
      logger.info(`User connected to socket: ${userId} (Socket ID: ${socket.id})`);

      // Check if user is admin and join them to administrative channel
      socket.on('join_admin', (data) => {
        if (data && data.role === 'admin') {
          socket.join('admin');
          logger.info(`Socket admin joined: User ${userId}`);
          // Send current worker pool status immediately upon joining
          const workerPool = require('./workerPool');
          socket.emit('worker:pool_status', workerPool.getPoolStatus());
        }
      });

      socket.on('disconnect', () => {
        logger.info(`User disconnected from socket: ${userId} (Socket ID: ${socket.id})`);
      });
    });

    this.registerEventBindings();
  }

  registerEventBindings() {
    // 1. Listen for chunk upload progress and broadcast to user room
    eventService.on('upload:chunk_uploaded', (data) => {
      if (this.io) {
        this.io.to(data.userId.toString()).emit('upload:progress', {
          uploadId: data.uploadId,
          progress: data.progress,
          chunkIndex: data.chunkIndex,
          totalChunks: data.totalChunks
        });
      }
    });

    // 2. Listen for file processed events and notify user
    eventService.on('file:processed', (data) => {
      if (this.io) {
        this.io.to(data.userId.toString()).emit('notification', {
          type: 'success',
          message: `File "${data.fileName}" processed successfully. Integrity verification complete.`,
          data
        });
        
        // Refresh directory event
        this.io.to(data.userId.toString()).emit('files:refresh');
      }
    });

    // 3. Listen for file processing failures
    eventService.on('file:processing_failed', (data) => {
      if (this.io) {
        // Find file details to determine owner
        const File = require('../models/File');
        File.findById(data.fileId).then(file => {
          if (file) {
            this.io.to(file.owner.toString()).emit('notification', {
              type: 'error',
              message: `Processing failed for file "${file.name}": ${data.error}`
            });
            this.io.to(file.owner.toString()).emit('files:refresh');
          }
        });
      }
    });

    // 4. File shared notification
    eventService.on('file:shared', (data) => {
      if (this.io) {
        this.io.to(data.sharedWithId.toString()).emit('notification', {
          type: 'info',
          message: `User "${data.sharedByName}" shared file "${data.fileName}" with you (${data.permission} access).`
        });
        this.io.to(data.sharedWithId.toString()).emit('files:refresh');
      }
    });

    // 5. Worker Pool status broadcasted to administrative channel
    eventService.on('worker:pool_status', (poolStatus) => {
      if (this.io) {
        this.io.to('admin').emit('worker:pool_status', poolStatus);
      }
    });

    eventService.on('worker:task_started', (data) => {
      if (this.io) {
        this.io.to('admin').emit('worker:task_log', {
          time: new Date().toLocaleTimeString(),
          message: `Worker ${data.workerId} started task ${data.taskId} (${data.taskType}). Active load: ${data.activeTasks}`
        });
      }
    });

    eventService.on('worker:task_completed', (data) => {
      if (this.io) {
        this.io.to('admin').emit('worker:task_log', {
          time: new Date().toLocaleTimeString(),
          message: `Worker ${data.workerId} completed task ${data.taskId} (${data.taskType}).`
        });
      }
    });

    eventService.on('worker:task_failed', (data) => {
      if (this.io) {
        this.io.to('admin').emit('worker:task_log', {
          time: new Date().toLocaleTimeString(),
          message: `Worker ${data.workerId} failed task ${data.taskId} (${data.taskType}). Error: ${data.error}`
        });
      }
    });
  }
}

module.exports = new SocketService();
