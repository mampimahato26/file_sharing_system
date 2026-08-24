const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(process.env.LOG_DIR || 'logs');
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'storage/uploads');
const TEMP_DIR = path.resolve(process.env.TEMP_DIR || 'storage/temp_chunks');

// Ensure directories exist
const initializeDirectories = () => {
  const dirs = [LOG_DIR, UPLOAD_DIR, TEMP_DIR];
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`[Init] Created directory: ${dir}`);
    }
  });
};

// Initialize directories immediately on import
initializeDirectories();

const combinedLogStream = fs.createWriteStream(path.join(LOG_DIR, 'combined.log'), { flags: 'a' });
const errorLogStream = fs.createWriteStream(path.join(LOG_DIR, 'errors.log'), { flags: 'a' });

const getTimestamp = () => new Date().toISOString();

const log = (level, message, meta = '') => {
  const metaString = meta ? ` | Meta: ${JSON.stringify(meta)}` : '';
  const logMessage = `[${getTimestamp()}] [${level.toUpperCase()}] ${message}${metaString}\n`;
  
  // Write to combined log
  combinedLogStream.write(logMessage);
  
  // Write to error log if it's an error
  if (level.toLowerCase() === 'error') {
    errorLogStream.write(logMessage);
  }

  // Console formatting
  let color = '\x1b[0m'; // Reset
  if (level.toLowerCase() === 'info') color = '\x1b[36m'; // Cyan
  if (level.toLowerCase() === 'warn') color = '\x1b[33m'; // Yellow
  if (level.toLowerCase() === 'error') color = '\x1b[31m'; // Red
  if (level.toLowerCase() === 'success') color = '\x1b[32m'; // Green

  console.log(`${color}[${level.toUpperCase()}]\x1b[0m ${message}${meta ? ' ' + JSON.stringify(meta) : ''}`);
};

const logger = {
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
  success: (message, meta) => log('success', message, meta),
  initializeDirectories // export if needed
};

module.exports = logger;
