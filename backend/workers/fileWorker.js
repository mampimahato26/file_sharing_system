const { parentPort } = require('worker_threads');
const fs = require('fs');
const crypto = require('crypto');
const zlib = require('zlib');

// Stream-based SHA-256 hash calculation (efficient for GB files)
const calculateHash = (filePath) => {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(filePath)) {
      return reject(new Error(`File not found for hashing: ${filePath}`));
    }
    
    const hash = crypto.createHash('sha256');
    const input = fs.createReadStream(filePath);

    input.on('data', (chunk) => {
      hash.update(chunk);
    });

    input.on('end', () => {
      resolve(hash.digest('hex'));
    });

    input.on('error', (err) => {
      reject(err);
    });
  });
};

// Stream-based Gzip compression (efficient for GB files)
const compressFile = (filePath, outputPath) => {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(filePath)) {
      return reject(new Error(`File not found for compression: ${filePath}`));
    }

    const readStream = fs.createReadStream(filePath);
    const writeStream = fs.createWriteStream(outputPath);
    const gzip = zlib.createGzip();

    readStream
      .pipe(gzip)
      .pipe(writeStream)
      .on('finish', () => {
        try {
          const stats = fs.statSync(outputPath);
          resolve({
            compressedPath: outputPath,
            compressedSize: stats.size
          });
        } catch (err) {
          reject(err);
        }
      })
      .on('error', (err) => {
        reject(err);
      });
  });
};

// Listen for message task inputs from the main thread pool
parentPort.on('message', async (message) => {
  const { taskId, type, data } = message;

  try {
    let result;
    if (type === 'hash') {
      const hashVal = await calculateHash(data.filePath);
      result = { hash: hashVal };
    } else if (type === 'compress') {
      const compressionResult = await compressFile(data.filePath, data.outputPath);
      result = compressionResult;
    } else {
      throw new Error(`Unknown task type: ${type}`);
    }

    parentPort.postMessage({
      taskId,
      success: true,
      result
    });
  } catch (error) {
    parentPort.postMessage({
      taskId,
      success: false,
      error: error.message
    });
  }
});
