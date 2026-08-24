const { Worker } = require('worker_threads');
const path = require('path');
const logger = require('./logger');
const eventService = require('../events/eventService');

class WorkerPool {
  constructor(size = 4) {
    this.size = size;
    this.workers = []; // Array of { id, worker, activeTasks, totalProcessed }
    this.pendingTasks = new Map(); // taskId -> { resolve, reject, taskInfo }
    this.taskIdCounter = 0;
    
    this.initializePool();
  }

  initializePool() {
    logger.info(`Initializing Worker Pool with size: ${this.size}`);
    const workerScript = path.join(__dirname, '../workers/fileWorker.js');

    for (let i = 0; i < this.size; i++) {
      this.createWorker(i, workerScript);
    }
  }

  createWorker(id, scriptPath) {
    try {
      const worker = new Worker(scriptPath);
      
      const workerInfo = {
        id,
        worker,
        activeTasks: 0,
        totalProcessed: 0,
        status: 'idle'
      };

      worker.on('message', (response) => {
        this.handleWorkerMessage(id, response);
      });

      worker.on('error', (err) => {
        logger.error(`Worker ${id} encountered an error:`, err.message);
        eventService.emit('worker:error', { workerId: id, error: err.message });
      });

      worker.on('exit', (code) => {
        logger.warn(`Worker ${id} exited with code ${code}`);
        this.handleWorkerExit(id, scriptPath);
      });

      this.workers[id] = workerInfo;
      logger.success(`Worker Thread ${id} successfully started`);
    } catch (error) {
      logger.error(`Failed to create worker thread ${id}:`, error.message);
    }
  }

  handleWorkerMessage(workerId, response) {
    const { taskId, success, result, error } = response;
    const task = this.pendingTasks.get(taskId);

    if (!task) {
      logger.warn(`Received response for unknown/expired task: ${taskId}`);
      return;
    }

    // Decrement worker active tasks count
    const workerInfo = this.workers[workerId];
    if (workerInfo) {
      workerInfo.activeTasks = Math.max(0, workerInfo.activeTasks - 1);
      workerInfo.totalProcessed += 1;
      workerInfo.status = workerInfo.activeTasks > 0 ? 'busy' : 'idle';
    }

    this.pendingTasks.delete(taskId);

    // Emit pool utilization update event
    this.emitPoolStatus();

    if (success) {
      logger.info(`Worker ${workerId} completed task ${taskId} (${task.taskInfo.type})`);
      eventService.emit('worker:task_completed', { workerId, taskId, taskType: task.taskInfo.type });
      task.resolve(result);
    } else {
      logger.error(`Worker ${workerId} failed task ${taskId} (${task.taskInfo.type}): ${error}`);
      eventService.emit('worker:task_failed', { workerId, taskId, taskType: task.taskInfo.type, error });
      task.reject(new Error(error));
    }
  }

  handleWorkerExit(workerId, scriptPath) {
    logger.warn(`Worker ${workerId} died. Cleaning up pending tasks and respawning...`);

    // Clean up pending tasks assigned to this worker
    for (const [taskId, task] of this.pendingTasks.entries()) {
      if (task.assignedWorkerId === workerId) {
        task.reject(new Error(`Worker thread ${workerId} terminated unexpectedly.`));
        this.pendingTasks.delete(taskId);
      }
    }

    // Respawn worker
    this.createWorker(workerId, scriptPath);
    this.emitPoolStatus();
  }

  // Least-loaded worker scheduling
  getLeastLoadedWorker() {
    let bestWorker = null;
    let minLoad = Infinity;

    for (const workerInfo of this.workers) {
      if (workerInfo && workerInfo.activeTasks < minLoad) {
        minLoad = workerInfo.activeTasks;
        bestWorker = workerInfo;
      }
    }
    return bestWorker;
  }

  /**
   * Run a task in the worker pool
   * @param {string} type - 'hash' | 'compress'
   * @param {object} data - Task payload
   * @returns {Promise}
   */
  runTask(type, data) {
    return new Promise((resolve, reject) => {
      const taskId = `task_${++this.taskIdCounter}_${Date.now()}`;
      
      const workerInfo = this.getLeastLoadedWorker();
      if (!workerInfo) {
        return reject(new Error('No active workers available in pool'));
      }

      const taskInfo = { type, data };
      this.pendingTasks.set(taskId, { resolve, reject, taskInfo, assignedWorkerId: workerInfo.id });

      workerInfo.activeTasks += 1;
      workerInfo.status = 'busy';

      logger.info(`Routing task ${taskId} (${type}) to least-loaded Worker ${workerInfo.id} (Active tasks: ${workerInfo.activeTasks})`);
      
      eventService.emit('worker:task_started', { 
        workerId: workerInfo.id, 
        taskId, 
        taskType: type,
        activeTasks: workerInfo.activeTasks
      });

      this.emitPoolStatus();

      workerInfo.worker.postMessage({
        taskId,
        type,
        data
      });
    });
  }

  emitPoolStatus() {
    const status = this.getPoolStatus();
    eventService.emit('worker:pool_status', status);
  }

  getPoolStatus() {
    return this.workers.map(w => ({
      id: w.id,
      activeTasks: w.activeTasks,
      totalProcessed: w.totalProcessed,
      status: w.status
    }));
  }

  shutdown() {
    logger.info('Shutting down Worker Pool...');
    for (const workerInfo of this.workers) {
      if (workerInfo) {
        workerInfo.worker.terminate();
      }
    }
  }
}

// Instantiate pool based on config
const maxWorkers = parseInt(process.env.MAX_WORKERS || '4', 10);
const workerPool = new WorkerPool(maxWorkers);

module.exports = workerPool;
