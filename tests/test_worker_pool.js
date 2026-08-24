require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const workerPool = require('../backend/services/workerPool');
const eventService = require('../backend/events/eventService');

const runTest = async () => {
  console.log('=== STARTING WORKER POOL SYSTEM TEST ===');
  
  // Get this file itself as input
  const testFile = __filename;
  console.log(`Input Test File: ${testFile}`);
  
  // 1. Calculate SHA-256 in main thread using standard library
  const fileBuffer = fs.readFileSync(testFile);
  const mainThreadHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  console.log(`Main Thread computed hash: ${mainThreadHash}`);

  // Set up listeners for worker feedback
  eventService.on('worker:task_started', (data) => {
    console.log(`[Event: Task Started] Task ID: ${data.taskId} on Worker ${data.workerId}`);
  });

  eventService.on('worker:task_completed', (data) => {
    console.log(`[Event: Task Completed] Task ID: ${data.taskId} on Worker ${data.workerId}`);
  });

  // 2. Queue multiple parallel tasks in the worker pool to verify concurrency & load balance distribution
  console.log('Dispatching 4 hashing tasks in parallel...');
  try {
    const tasks = [
      workerPool.runTask('hash', { filePath: testFile }),
      workerPool.runTask('hash', { filePath: testFile }),
      workerPool.runTask('hash', { filePath: testFile }),
      workerPool.runTask('hash', { filePath: testFile })
    ];

    const results = await Promise.all(tasks);
    
    // Validate results
    let allMatches = true;
    results.forEach((res, i) => {
      console.log(`Task ${i + 1} Result Hash: ${res.hash}`);
      if (res.hash !== mainThreadHash) {
        allMatches = false;
      }
    });

    if (allMatches) {
      console.log('\x1b[32m✔ SUCCESS: All worker results match the main thread calculation!\x1b[0m');
    } else {
      console.log('\x1b[31m✘ FAILURE: Worker calculated hash did not match!\x1b[0m');
    }
  } catch (err) {
    console.error('Test errored out:', err.message);
  } finally {
    // Terminate worker pool so process can exit cleanly
    workerPool.shutdown();
    console.log('=== WORKER POOL TEST FINISHED ===');
    process.exit(0);
  }
};

// Run after a short delay to let worker threads boot up
setTimeout(runTest, 1000);
