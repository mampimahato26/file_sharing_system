require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');

const connectDB = require('./config/db');
const logger = require('./services/logger');
const socketService = require('./services/socketService');

// Make sure event handlers are registered
require('./events/eventHandlers');

const app = express();
const server = http.createServer(app);

// 1. Establish database connection
connectDB();

// 2. Global Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// HTTP Request Logger middleware
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.originalUrl} | Client IP: ${req.ip}`);
  next();
});

// 3. API Routes Mounting
app.use('/api/auth', require('./routes/auth'));
app.use('/api/files', require('./routes/files'));
app.use('/api/shares', require('./routes/shares'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/admin', require('./routes/admin'));

// 4. Serve Frontend Static Directory
app.use(express.static(path.join(__dirname, '../frontend')));

// Handle SPA routing - send fallback HTML index for any unmatched route
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// 5. Global Error Handling Middleware
app.use((err, req, res, next) => {
  logger.error(`Express Global Error: ${err.message}`, err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

// 6. Initialize Socket.IO Services
socketService.initialize(server);

// 7. Start HTTP Server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  logger.success(`=============================================================`);
  logger.success(` SERVER RUNNING IN DEVELOPMENT MODE`);
  logger.success(` Port: ${PORT}`);
  logger.success(` Local access URL: http://localhost:${PORT}`);
  logger.success(`=============================================================`);
});

// Graceful Shutdown Handler
process.on('SIGTERM', () => {
  logger.warn('SIGTERM received. Starting graceful shutdown...');
  const workerPool = require('./services/workerPool');
  workerPool.shutdown();
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.warn('SIGINT (Ctrl+C) received. Starting graceful shutdown...');
  const workerPool = require('./services/workerPool');
  workerPool.shutdown();
  server.close(() => {
    logger.info('HTTP server closed.');
    process.exit(0);
  });
});
