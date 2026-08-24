class ResumableUploader {
  /**
   * @param {File} file - File object to upload
   * @param {string} token - JWT user token
   * @param {object} callbacks - Callback hooks
   */
  constructor(file, token, { onProgress, onComplete, onError, onStateChange }) {
    this.file = file;
    this.token = token;
    this.onProgress = onProgress || (() => {});
    this.onComplete = onComplete || (() => {});
    this.onError = onError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.uploadId = null;
    this.chunkSize = 2 * 1024 * 1024; // 2MB default chunks
    this.totalChunks = 0;
    this.uploadedChunks = new Set();
    this.status = 'idle'; // 'idle' | 'uploading' | 'paused' | 'merging' | 'completed' | 'failed'
    this.activeRequest = null;
    this.retries = 3;
  }

  updateStatus(newStatus) {
    this.status = newStatus;
    this.onStateChange(this.status);
  }

  async start() {
    try {
      if (this.status === 'uploading' || this.status === 'merging') return;

      this.updateStatus('uploading');

      // Step 1: If session not initiated, initialize it
      if (!this.uploadId) {
        console.log(`Initiating upload session for: ${this.file.name}`);
        const response = await fetch('/api/files/upload/initiate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`
          },
          body: JSON.stringify({
            fileName: this.file.name,
            fileSize: this.file.size,
            fileType: this.file.type || 'application/octet-stream'
          })
        });

        const resData = await response.json();
        if (!resData.success) {
          throw new Error(resData.message || 'Failed to initiate upload session');
        }

        this.uploadId = resData.data.uploadId;
        this.chunkSize = resData.data.chunkSize;
        this.totalChunks = resData.data.totalChunks;
        this.uploadedChunks.clear();
      } else {
        // Fetch current session status from server to sync in case of interruption
        console.log(`Resuming upload session: ${this.uploadId}`);
        const statusResponse = await fetch(`/api/files/upload/status/${this.uploadId}`, {
          headers: {
            'Authorization': `Bearer ${this.token}`
          }
        });
        const statusData = await statusResponse.json();
        if (statusData.success) {
          this.uploadedChunks = new Set(statusData.data.uploadedChunks);
        }
      }

      // Step 2: Upload remaining chunks
      await this.uploadChunksLoop();

    } catch (error) {
      console.error('Uploader Start Error:', error);
      this.updateStatus('failed');
      this.onError(error.message);
    }
  }

  async uploadChunksLoop() {
    for (let index = 0; index < this.totalChunks; index++) {
      // Skip already uploaded chunks
      if (this.uploadedChunks.has(index)) {
        continue;
      }

      // Check if paused mid-loop
      if (this.status !== 'uploading') {
        return;
      }

      // Perform upload for this chunk with retry capabilities
      let success = false;
      let attempt = 0;
      while (!success && attempt < this.retries) {
        try {
          attempt++;
          await this.uploadChunk(index);
          this.uploadedChunks.add(index);
          success = true;

          // Notify progress
          const progressPercent = Math.round((this.uploadedChunks.size / this.totalChunks) * 100);
          this.onProgress(progressPercent);
        } catch (err) {
          console.warn(`Attempt ${attempt} failed for chunk ${index}: ${err.message}`);
          if (attempt >= this.retries) {
            this.updateStatus('failed');
            this.onError(`Failed to upload chunk ${index} after ${this.retries} attempts: ${err.message}`);
            return;
          }
          // Exponential backoff delay before retrying
          await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
        }
      }
    }

    // Step 3: Complete upload (Merge chunks on server)
    if (this.status === 'uploading') {
      this.updateStatus('merging');
      try {
        console.log(`All chunks uploaded. Completing merge request: ${this.uploadId}`);
        const response = await fetch('/api/files/upload/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`
          },
          body: JSON.stringify({ uploadId: this.uploadId })
        });

        const resData = await response.json();
        if (!resData.success) {
          throw new Error(resData.message || 'Chunk merging failed on server');
        }

        this.updateStatus('completed');
        this.onComplete(resData.data);
      } catch (err) {
        console.error('Merging Error:', err);
        this.updateStatus('failed');
        this.onError(err.message);
      }
    }
  }

  uploadChunk(index) {
    return new Promise((resolve, reject) => {
      const start = index * this.chunkSize;
      const end = Math.min(start + this.chunkSize, this.file.size);
      const chunkBlob = this.file.slice(start, end);

      const controller = new AbortController();
      this.activeRequest = controller;

      fetch(`/api/files/upload/chunk?uploadId=${this.uploadId}&chunkIndex=${index}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'x-upload-id': this.uploadId,
          'x-chunk-index': index.toString()
        },
        body: chunkBlob,
        signal: controller.signal
      })
      .then(async (res) => {
        this.activeRequest = null;
        const data = await res.json();
        if (res.ok && data.success) {
          resolve(data);
        } else {
          reject(new Error(data.message || `HTTP Status ${res.status}`));
        }
      })
      .catch((err) => {
        this.activeRequest = null;
        reject(err);
      });
    });
  }

  pause() {
    if (this.status !== 'uploading') return;

    this.updateStatus('paused');
    if (this.activeRequest) {
      console.log(`Aborting active chunk upload for session: ${this.uploadId}`);
      this.activeRequest.abort();
      this.activeRequest = null;
    }
  }

  resume() {
    if (this.status !== 'paused') return;
    this.start();
  }
}
