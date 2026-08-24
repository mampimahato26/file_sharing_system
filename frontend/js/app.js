// Global State Management
let currentUser = null;
let userToken = null;
let socket = null;
let speedChart = null;
let typeChart = null;
let adminPollInterval = null;
const uploadQueue = new Map(); // uploadId -> ResumableUploader instance

// DOM Elements
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');
const formLogin = document.getElementById('form-login');
const formRegister = document.getElementById('form-register');
const profileUsername = document.getElementById('profile-username');
const profileRole = document.getElementById('profile-role');
const navAdmin = document.getElementById('nav-admin');
const currentTabTitle = document.getElementById('current-tab-title');
const socketStatus = document.getElementById('socket-status');
const btnLogout = document.getElementById('btn-logout');
const btnRefreshView = document.getElementById('btn-refresh-view');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const activeTransfers = document.getElementById('active-transfers');
const noTransfersMsg = document.getElementById('no-transfers-msg');
const filesList = document.getElementById('files-list');
const sharedFilesList = document.getElementById('shared-files-list');
const shareUserSelector = document.getElementById('share-user-selector');
const formShareFile = document.getElementById('form-share-file');
const shareFileIdInput = document.getElementById('share-file-id');

// Admin Platform Users card - show all users on click
const adminUsersCard = document.getElementById('admin-users-card');

if (adminUsersCard) {
  adminUsersCard.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/auth/users', {
        headers: {
          'Authorization': `Bearer ${userToken}`
        }
      });

      const responseData = await res.json();

      if (!res.ok || !responseData.success) {
        alert(responseData.message || 'Unable to load users');
        return;
      }

      const users = responseData.data;

      if (!users || users.length === 0) {
        alert('No users found.');
        return;
      }

      const userList = users.map((user, index) =>
        `${index + 1}. ${user.username} | ${user.email}`
      ).join('\n');

      alert(`Platform Users (${users.length})\n\n${userList}`);
    } catch (err) {
      console.error('Failed to load platform users:', err);
      alert('Failed to load platform users.');
    }
  });
}
// Active view tabs
const navLinks = document.querySelectorAll('.sidebar-nav .nav-link');
const tabViews = document.querySelectorAll('.tab-view');

// ==========================================
// 1. INITIALIZATION & SESSION MANAGEMENT    
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  //const cachedUser = localStorage.getItem('user');
  const cachedUser = sessionStorage.getItem('user');
 // const cachedToken = localStorage.getItem('token');
  const cachedToken = sessionStorage.getItem('token');
  if (cachedUser && cachedToken) {
    currentUser = JSON.parse(cachedUser);
    userToken = cachedToken;
    showApp();
  } else {
    showAuth();
  }
});

function showAuth() {
  authContainer.classList.remove('d-none');
  appContainer.classList.add('d-none');
  stopAdminPolling();
  if (socket) socket.disconnect();
}

function showApp() {
  authContainer.classList.add('d-none');
  appContainer.classList.remove('d-none');

  profileUsername.textContent = currentUser.username;
  profileRole.textContent = currentUser.role.toUpperCase();

  if (currentUser.role === 'admin') {
    navAdmin.classList.remove('d-none');
    document.getElementById('user-avatar-icon').className = 'fa-solid fa-user-shield text-warning';
  } else {
    navAdmin.classList.add('d-none');
    document.getElementById('user-avatar-icon').className = 'fa-solid fa-user text-cyan';
  }

  initializeSocket();
  switchTab('storage');
}

btnLogout.addEventListener('click', (e) => {
  e.preventDefault();
  //localStorage.removeItem('user');
  sessionStorage.removeItem('user');
 // localStorage.removeItem('token');
  sessionStorage.removeItem('token');
  currentUser = null;
  userToken = null;
  showAuth();
});

// Auth form submissions
formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  const spinner = document.getElementById('login-spinner');
  spinner.classList.remove('d-none');
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      currentUser = { username: data.data.username, email: data.data.email, role: data.data.role };
      userToken = data.data.token;
      //localStorage.setItem('user', JSON.stringify(currentUser));
      sessionStorage.setItem('user', JSON.stringify(currentUser));
      //localStorage.setItem('token', userToken);
      sessionStorage.setItem('token', userToken);
      showApp();
    } else {
      alert(data.message || 'Login failed');
    }
  } catch (err) {
    alert('Server unreachable during login');
  } finally {
    spinner.classList.add('d-none');
  }
});

formRegister.addEventListener('submit', async (e) => {
  e.preventDefault();
  const spinner = document.getElementById('register-spinner');
  spinner.classList.remove('d-none');
  const username = document.getElementById('reg-username').value;
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;
  const role = document.getElementById('reg-role').value;

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password, role })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      currentUser = { username: data.data.username, email: data.data.email, role: data.data.role };
      userToken = data.data.token;
      localStorage.setItem('user', JSON.stringify(currentUser));
      localStorage.setItem('token', userToken);
      showApp();
    } else {
      alert(data.message || 'Registration failed');
    }
  } catch (err) {
    alert('Server unreachable during registration');
  } finally {
    spinner.classList.add('d-none');
  }
});

// ==========================================
// 2. SOCKET.IO INTEGRATION (REAL-TIME UPDATES)
// ==========================================
function initializeSocket() {
  if (socket) socket.disconnect();

  // Connect utilizing handshake auth parameter
  socket = io({
    auth: { token: userToken }
  });

  socket.on('connect', () => {
    socketStatus.className = 'badge bg-success rounded-pill px-3 py-2';
    socketStatus.innerHTML = '<i class="fa-solid fa-circle-nodes me-2"></i>Connected';

    // Join administrative channel if role allows
    if (currentUser.role === 'admin') {
      socket.emit('join_admin', { role: 'admin' });
    }
  });

  socket.on('disconnect', () => {
    socketStatus.className = 'badge bg-danger rounded-pill px-3 py-2';
    socketStatus.innerHTML = '<i class="fa-solid fa-circle-nodes me-2"></i>Offline';
  });

  socket.on('connect_error', () => {
    socketStatus.className = 'badge bg-warning text-dark rounded-pill px-3 py-2';
    socketStatus.innerHTML = '<i class="fa-solid fa-circle-nodes me-2"></i>Auth Failed';
  });

  // Receive notifications in real-time
  socket.on('notification', (data) => {
    showToast(data.type, data.message);
  });

  // Listen for refresh triggers
  socket.on('files:refresh', () => {
    fetchFiles();
  });

  // Listen for live upload percentage progress
  socket.on('upload:progress', (data) => {
    updateQueueProgressBar(data.uploadId, data.progress);
  });

  // Admin socket bindings
  socket.on('worker:pool_status', (poolStatus) => {
    if (document.getElementById('view-admin').classList.contains('active')) {
      renderWorkersGrid(poolStatus);
    }
  });

  socket.on('worker:task_log', (logData) => {
    if (document.getElementById('view-admin').classList.contains('active')) {
      printAdminConsoleLog(logData);
    }
  });
}

function showToast(type, message) {
  // Create beautiful bootstrap alert wrapper dynamically
  const toastContainer = document.createElement('div');
  toastContainer.style.position = 'fixed';
  toastContainer.style.top = '24px';
  toastContainer.style.right = '24px';
  toastContainer.style.zIndex = '9999';

  let alertColor = 'info';
  if (type === 'success') alertColor = 'success';
  if (type === 'error') alertColor = 'danger';
  if (type === 'warning') alertColor = 'warning';

  toastContainer.innerHTML = `
    <div class="alert alert-${alertColor} alert-dismissible fade show shadow-lg border border-secondary" role="alert" style="backdrop-filter: blur(10px); background: rgba(18, 20, 36, 0.95); color: #fff;">
      <div class="d-flex align-items-center gap-2">
        <i class="fa-solid ${type === 'success' ? 'fa-circle-check text-success' : type === 'error' ? 'fa-triangle-exclamation text-danger' : 'fa-circle-info text-cyan'}"></i>
        <span>${message}</span>
      </div>
      <button type="button" class="btn-close btn-close-white" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>
  `;
  document.body.appendChild(toastContainer);
  setTimeout(() => {
    toastContainer.remove();
  }, 6000);
}

// ==========================================
// 3. TAB CONTROLLER & ROUTING NAVIGATION     
// ==========================================
navLinks.forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const tabName = link.getAttribute('data-tab');
    switchTab(tabName);
  });
});

function switchTab(tabName) {
  navLinks.forEach(l => l.classList.remove('active'));
  tabViews.forEach(v => v.classList.remove('active'));

  const activeLink = document.querySelector(`.sidebar-nav [data-tab="${tabName}"]`);
  const activeView = document.getElementById(`view-${tabName}`);

  if (activeLink && activeView) {
    activeLink.classList.add('active');
    activeView.classList.add('active');
    currentTabTitle.textContent = activeLink.querySelector('span').textContent;
  }

  // Refresh tab content dynamically
  stopAdminPolling();
  if (tabName === 'storage' || tabName === 'shared') {
    fetchFiles();
  } else if (tabName === 'analytics') {
    fetchAnalytics();
  } else if (tabName === 'admin') {
    fetchAdminMetrics();
    startAdminPolling();
  }
}

btnRefreshView.addEventListener('click', () => {
  const activeView = document.querySelector('.tab-view.active');
  const viewId = activeView.id.replace('view-', '');
  switchTab(viewId);
});

// ==========================================
// 4. STORAGE & CHUNKED FILE UPLOADER STATE  
// ==========================================

// Drag & Drop event bindings
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (e.dataTransfer.files.length > 0) {
    handleFileUpload(e.dataTransfer.files[0]);
  }
});

dropZone.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  if (fileInput.files.length > 0) {
    handleFileUpload(fileInput.files[0]);
    fileInput.value = ''; // Reset input selection
  }
});

function handleFileUpload(file) {
  noTransfersMsg.classList.add('d-none');

  // Construct dynamic transfer card inside the side list
  const transferId = `uploader_${Date.now()}`;
  const card = document.createElement('div');
  card.className = 'transfer-card';
  card.id = transferId;
  card.innerHTML = `
    <div class="transfer-info">
      <span class="transfer-name" title="${file.name}">${file.name}</span>
      <span class="transfer-percent" id="${transferId}_percent">0%</span>
    </div>
    <div class="progress" style="height: 6px;">
      <div class="progress-bar bg-cyan progress-bar-striped progress-bar-animated" id="${transferId}_bar" role="progressbar" style="width: 100%"></div>
    </div>
    <div class="transfer-progress-meta">
      <span id="${transferId}_status">Initiating...</span>
      <div class="d-flex gap-2">
        <button class="btn btn-dark btn-xs py-0 px-1 border border-secondary" id="${transferId}_btn_pause" style="font-size: 10px;">
          <i class="fa-solid fa-pause"></i>
        </button>
        <button class="btn btn-dark btn-xs py-0 px-1 border border-secondary d-none" id="${transferId}_btn_resume" style="font-size: 10px;">
          <i class="fa-solid fa-play"></i>
        </button>
      </div>
    </div>
  `;
  activeTransfers.appendChild(card);

  // Initialize Resumable Uploader Class
  const uploader = new ResumableUploader(file, userToken, {
    onProgress: (percent) => {
      updateQueueProgressBar(uploader.uploadId, percent);
    },
    onStateChange: (status) => {
      document.getElementById(`${transferId}_status`).textContent = status.toUpperCase();
      const btnPause = document.getElementById(`${transferId}_btn_pause`);
      const btnResume = document.getElementById(`${transferId}_btn_resume`);

      if (status === 'paused') {
        btnPause.classList.add('d-none');
        btnResume.classList.remove('d-none');
        document.getElementById(`${transferId}_bar`).classList.remove('progress-bar-animated');
      } else if (status === 'uploading') {
        btnPause.classList.remove('d-none');
        btnResume.classList.add('d-none');
        document.getElementById(`${transferId}_bar`).classList.add('progress-bar-animated');
      } else if (status === 'completed' || status === 'failed') {
        btnPause.classList.add('d-none');
        btnResume.classList.add('d-none');

        if (status === 'completed') {
          document.getElementById(`${transferId}_bar`).style.width = '100%';
          document.getElementById(`${transferId}_percent`).textContent = '100%';
          document.getElementById(`${transferId}_status`).textContent = 'COMPLETED';
          document.getElementById(`${transferId}_bar`).classList.remove('progress-bar-animated');
        }

        setTimeout(() => card.remove(), 4000);
      }
    },
    onComplete: (fileData) => {
      showToast('success', `Upload complete: ${fileData.name}`);
      fetchFiles();
    },
    onError: (errMessage) => {
      showToast('error', `Upload failed: ${errMessage}`);
    }
  });

  // Bind buttons
  document.getElementById(`${transferId}_btn_pause`).addEventListener('click', () => uploader.pause());
  document.getElementById(`${transferId}_btn_resume`).addEventListener('click', () => uploader.resume());

  // Begin transfer
  uploader.start().then(() => {
    // Map active uploadId once initiated
    if (uploader.uploadId) {
      uploadQueue.set(uploader.uploadId, { uploader, transferId });
    }
  });
}

function updateQueueProgressBar(uploadId, progress) {
  const item = uploadQueue.get(uploadId);
  if (item) {
    const { transferId } = item;
    const bar = document.getElementById(`${transferId}_bar`);
    const percentTxt = document.getElementById(`${transferId}_percent`);
    if (bar && percentTxt) {
      bar.style.width = `${progress}%`;
      percentTxt.textContent = `${progress}%`;
    }
  }
}

// ==========================================
// 5. FILE BROWSING & ACTIONS                 
// ==========================================
async function fetchFiles() {
  try {
    const res = await fetch('/api/files', {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const responseData = await res.json();
    if (!res.ok || !responseData.success) {
      return;
    }
    const { ownFiles, sharedFiles } = responseData.data;

    // RENDER OWN FILES
    filesList.innerHTML = '';
    if (ownFiles.length === 0) {
      filesList.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4"><i class="fa-solid fa-folder-open d-block fs-3 mb-2"></i>No files in your library</td></tr>`;
    } else {
      ownFiles.forEach(file => {
        const isCompleted = file.status === 'completed';
        filesList.innerHTML += `
          <tr>
            <td>
              <i class="fa-solid ${getFileIcon(file.type)} me-2 text-cyan"></i>
              <strong>${file.name}</strong>
            </td>
            <td>${formatBytes(file.size)}</td>
            <td>
              ${isCompleted
            ? '<span class="badge bg-success-subtle text-success border border-success-subtle px-2 py-1"><i class="fa-solid fa-circle-check me-1"></i>Verified</span>'
            : file.status === 'failed'
              ? '<span class="badge bg-danger-subtle text-danger border border-danger-subtle px-2 py-1"><i class="fa-solid fa-circle-xmark me-1"></i>Failed</span>'
              : '<span class="badge bg-warning-subtle text-warning border border-warning-subtle px-2 py-1"><span class="spinner-border spinner-border-sm me-1" style="width:10px; height:10px;"></span>Hashing...</span>'
          }
            </td>
            <td>
              <code>${file.sha256 ? file.sha256.substring(0, 16) + '...' : 'Calculating...'}</code>
              ${file.sha256 ? `<button class="btn btn-link btn-sm text-cyan p-0 ms-1" onclick="navigator.clipboard.writeText('${file.sha256}'); alert('Checksum copied!')"><i class="fa-solid fa-copy"></i></button>` : ''}
            </td>
            <td>
              <div class="d-flex gap-2">
                <button class="btn btn-outline-info btn-sm px-2" onclick="downloadFile('${file._id}', '${file.name}')" ${!isCompleted ? 'disabled' : ''}>
                  <i class="fa-solid fa-download"></i>
                </button>
                <button class="btn btn-outline-primary btn-sm px-2" onclick="openShareModal('${file._id}')">
                  <i class="fa-solid fa-share-nodes"></i>
                </button>
                <button class="btn btn-outline-danger btn-sm px-2" onclick="deleteFile('${file._id}')">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
              </div>
            </td>
          </tr>
        `;
      });
    }

    // RENDER SHARED FILES
    sharedFilesList.innerHTML = '';
    if (sharedFiles.length === 0) {
      sharedFilesList.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4"><i class="fa-solid fa-user-group d-block fs-3 mb-2"></i>No files shared with you</td></tr>`;
    } else {
      sharedFiles.forEach(file => {
        const isCompleted = file.status === 'completed';
        const hasModify = file.permission === 'modify';
        sharedFilesList.innerHTML += `
          <tr>
            <td>
              <i class="fa-solid ${getFileIcon(file.type)} me-2 text-purple"></i>
              <strong>${file.name}</strong>
            </td>
            <td>${formatBytes(file.size)}</td>
            <td>${file.sharedBy}</td>
            <td>
              <span class="badge bg-purple-subtle text-purple border border-purple-subtle px-2 py-1">${file.permission.toUpperCase()}</span>
            </td>
            <td>
              <div class="d-flex gap-2">
                <button class="btn btn-outline-info btn-sm px-2" onclick="downloadFile('${file._id}', '${file.name}')" ${!isCompleted ? 'disabled' : ''}>
                  <i class="fa-solid fa-download"></i>
                </button>
                ${hasModify ? `
                <button class="btn btn-outline-danger btn-sm px-2" onclick="deleteFile('${file._id}')">
                  <i class="fa-solid fa-trash-can"></i>
                </button>` : ''}
              </div>
            </td>
          </tr>
        `;
      });
    }

  } catch (err) {
    console.error('Failed to fetch storage catalog:', err);
  }
}

// Authenticated Stream-based file download
async function downloadFile(fileId, fileName) {
  showToast('info', `Downloading file "${fileName}" via streams...`);
  try {
    const response = await fetch(`/api/files/download/${fileId}`, {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const linkElement = document.createElement('a');
    linkElement.href = url;
    linkElement.download = fileName;
    document.body.appendChild(linkElement);
    linkElement.click();
    linkElement.remove();
    window.URL.revokeObjectURL(url);
    showToast('success', `Finished downloading: ${fileName}`);
  } catch (err) {
    showToast('error', `Download failed: ${err.message}`);
  }
}

async function deleteFile(fileId) {
  if (!confirm('Are you sure you want to permanently delete this file? This will remove it from disk.')) return;

  try {
    const res = await fetch(`/api/files/${fileId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast('success', 'File deleted successfully');
      fetchFiles();
    } else {
      alert(data.message || 'Failed to delete file');
    }
  } catch (err) {
    alert('Network error while deleting file');
  }
}

// ==========================================
// 6. FILE SHARING CONTROLS                   
// ==========================================
async function openShareModal(fileId) {
  shareFileIdInput.value = fileId;

  // Populate users selector
  try {
    const res = await fetch('/api/auth/users', {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const responseData = await res.json();
    if (res.ok && responseData.success) {
      shareUserSelector.innerHTML = '<option value="" disabled selected>Choose a platform user...</option>';
      responseData.data.forEach(user => {
        shareUserSelector.innerHTML += `<option value="${user.username}">${user.username} (${user.email})</option>`;
      });
    }
  } catch (err) {
    console.error('Failed to query users database:', err);
  }

  // Open modal
  const shareModal = new bootstrap.Modal(document.getElementById('shareModal'));
  shareModal.show();
}

formShareFile.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fileId = shareFileIdInput.value;
  const username = shareUserSelector.value;
  const permission = document.getElementById('share-permission').value;

  try {
    const res = await fetch('/api/shares', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`
      },
      body: JSON.stringify({
        fileId,
        targetUserEmailOrUsername: username,
        permission
      })
    });
    const data = await res.json();

    // Close modal
    const modalElement = document.getElementById('shareModal');
    const modalInstance = bootstrap.Modal.getInstance(modalElement);
    if (modalInstance) modalInstance.hide();

    if (res.ok && data.success) {
      showToast('success', `File successfully shared with ${username}`);
    } else {
      alert(data.message || 'Failed to share file');
    }
  } catch (err) {
    alert('Server error during sharing configuration');
  }
});

// ==========================================
// 7. CHARTJS PERFORMANCE ANALYTICS         
// ==========================================
async function fetchAnalytics() {
  try {
    const res = await fetch('/api/analytics/stats', {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const responseData = await res.json();
    if (!res.ok || !responseData.success) return;

    const data = responseData.data;

    // 1. Metric Cards
    document.getElementById('stats-total-transfers').textContent = data.totals.transfers;
    document.getElementById('stats-uploaded-volume').textContent = formatBytes(data.totals.uploadedVolume);
    document.getElementById('stats-success-ratio').textContent = `${data.totals.successRatio}%`;

    // 2. Setup Chart speeds timeline
    const speedTimeline = data.speedTimeline;
    const timestamps = [...new Set([
      ...speedTimeline.uploads.map(x => new Date(x.timestamp).toLocaleDateString()),
      ...speedTimeline.downloads.map(x => new Date(x.timestamp).toLocaleDateString())
    ])].slice(-10);

    const uploadSpeeds = timestamps.map(t => {
      const log = speedTimeline.uploads.find(x => new Date(x.timestamp).toLocaleDateString() === t);
      return log ? log.speedKB : 0;
    });

    const downloadSpeeds = timestamps.map(t => {
      const log = speedTimeline.downloads.find(x => new Date(x.timestamp).toLocaleDateString() === t);
      return log ? log.speedKB : 0;
    });

    if (speedChart) speedChart.destroy();
    const speedCanvas = document.getElementById('chart-speeds');
    speedChart = new Chart(speedCanvas, {
      type: 'line',
      data: {
        labels: timestamps,
        datasets: [
          {
            label: 'Upload Speed (KB/s)',
            data: uploadSpeeds,
            borderColor: '#00f2fe',
            backgroundColor: 'rgba(0, 242, 254, 0.05)',
            tension: 0.4,
            fill: true
          },
          {
            label: 'Download Speed (KB/s)',
            data: downloadSpeeds,
            borderColor: '#9d4edd',
            backgroundColor: 'rgba(157, 78, 221, 0.05)',
            tension: 0.4,
            fill: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#a0aec0' } }
        },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a0aec0' } },
          y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a0aec0' } }
        }
      }
    });

    // 3. Setup File type Category pie-chart
    const cats = data.fileCategories;
    if (typeChart) typeChart.destroy();
    const typeCanvas = document.getElementById('chart-types');
    typeChart = new Chart(typeCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Images', 'Documents', 'AV Media', 'Archives', 'Others'],
        datasets: [{
          data: [cats.images, cats.documents, cats.audioVideo, cats.compressed, cats.others],
          backgroundColor: ['#00f2fe', '#4facfe', '#9d4edd', '#ffb703', '#ff3366'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#a0aec0' }
          }
        }
      }
    });

  } catch (err) {
    console.error('Failed to query analytics:', err);
  }
}

// ==========================================
// 8. ADMINISTRATIVE METRICS & LOG MONITOR  
// ==========================================
async function fetchAdminMetrics() {
  try {
    const res = await fetch('/api/admin/metrics', {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const responseData = await res.json();
    if (!res.ok || !responseData.success) return;

    const data = responseData.data;

    // 1. Diagnostics Cards
    document.getElementById('admin-cpu-val').textContent = `${data.system.cpuLoad}%`;
    document.getElementById('admin-cpu-progress').style.width = `${data.system.cpuLoad}%`;

    const ramUsedGB = Math.round((data.system.usedMemory / 1024 / 1024 / 1024) * 100) / 100;
    const ramTotalGB = Math.round((data.system.totalMemory / 1024 / 1024 / 1024) * 100) / 100;
    const ramPercent = Math.round((data.system.usedMemory / data.system.totalMemory) * 100);
    document.getElementById('admin-ram-val').textContent = `${ramUsedGB} / ${ramTotalGB} GB`;
    document.getElementById('admin-ram-progress').style.width = `${ramPercent}%`;

    document.getElementById('admin-users-val').textContent = data.database.totalUsers;
    document.getElementById('admin-storage-val').textContent = formatBytes(data.database.totalStorageBytes);

    // 2. Render Workers pool load grid
    renderWorkersGrid(data.workerPool);

  } catch (err) {
    console.error('Admin metrics fetch failed:', err);
  }
}

function renderWorkersGrid(workers) {
  const grid = document.getElementById('workers-grid');
  grid.innerHTML = '';
  workers.forEach(w => {
    const isBusy = w.status === 'busy';
    grid.innerHTML += `
      <div class="col-md-6">
        <div class="worker-pill ${isBusy ? 'active-busy border border-warning' : ''}">
          <div class="worker-header">
            <span class="worker-title">Worker ${w.id}</span>
            <span class="badge ${isBusy ? 'bg-warning text-dark' : 'bg-success'} rounded-pill">${w.status.toUpperCase()}</span>
          </div>
          <div class="d-flex justify-content-between mt-3 text-muted" style="font-size:12px;">
            <span>Active Tasks: <strong>${w.activeTasks}</strong></span>
            <span>Total Handled: <strong>${w.totalProcessed}</strong></span>
          </div>
        </div>
      </div>
    `;
  });
}

async function fetchAdminLogs() {
  try {
    const res = await fetch('/api/admin/logs', {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const responseData = await res.json();
    if (res.ok && responseData.success) {
      const consolePanel = document.getElementById('console-logs');
      consolePanel.innerHTML = '';
      responseData.data.forEach(log => {
        const logClass = log.includes('[ERROR]') ? 'text-danger' : log.includes('[SUCCESS]') ? 'text-success' : log.includes('[WARN]') ? 'text-warning' : '';
        consolePanel.innerHTML += `<div class="log-entry ${logClass}">${log}</div>`;
      });
    }
  } catch (err) {
    console.error('Failed to query system logs:', err);
  }
}

function printAdminConsoleLog(logData) {
  const consolePanel = document.getElementById('console-logs');
  const logDiv = document.createElement('div');
  logDiv.className = 'log-entry';

  if (logData.message.includes('completed')) {
    logDiv.className += ' text-success';
  } else if (logData.message.includes('failed') || logData.message.includes('error')) {
    logDiv.className += ' text-danger';
  }

  logDiv.textContent = `[${logData.time}] ${logData.message}`;
  consolePanel.prepend(logDiv); // insert at top
}

function startAdminPolling() {
  fetchAdminLogs();
  adminPollInterval = setInterval(() => {
    fetchAdminMetrics();
  }, 3000);
}

function stopAdminPolling() {
  if (adminPollInterval) {
    clearInterval(adminPollInterval);
    adminPollInterval = null;
  }
}

// ==========================================
// 9. HELPER UTILITIES                       
// ==========================================
function getFileIcon(type) {
  const t = (type || '').toLowerCase();
  if (t.includes('image')) return 'fa-file-image';
  if (t.includes('pdf')) return 'fa-file-pdf';
  if (t.includes('word') || t.includes('text')) return 'fa-file-lines';
  if (t.includes('zip') || t.includes('compressed') || t.includes('rar')) return 'fa-file-zipper';
  if (t.includes('video') || t.includes('audio') || t.includes('mp4') || t.includes('mp3')) return 'fa-file-video';
  return 'fa-file';
}

function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}
