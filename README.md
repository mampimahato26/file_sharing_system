# FileSphere — Event-Driven File Sharing Platform

FileSphere is a full-stack **Event-Driven File Sharing Platform** designed for secure, reliable, and efficient sharing of large files.

The platform supports **user authentication, large-file uploads, resumable/chunked transfers, file sharing, checksum verification, Worker Thread based processing, real-time updates, analytics, and an Admin monitoring console.**

---

## ✨ Features

- 🔐 User Registration & JWT-based Login
- 👥 User and Admin Role Management
- 📤 Large File Upload
- 🔄 Chunked & Resumable File Upload
- 📥 Resumable File Download using HTTP Range Requests
- 🔗 File Sharing Between Users
- 🔒 Protected API Routes
- ✅ SHA-256 File Checksum Verification
- ⚙️ Node.js Worker Thread Pool
- ⚖️ Least-Loaded Worker Selection
- 🔄 Real-Time Updates using Socket.IO
- 📊 File Transfer Analytics
- 🖥️ Admin Monitoring Console
- 💻 CPU & RAM Monitoring
- 💾 Disk Storage Monitoring
- 📋 Live Server Console Logs
- 🗄️ MongoDB-based User & File Metadata Management

---

## 🛠️ Technologies Used

### Frontend

- HTML5
- CSS3
- JavaScript
- Socket.IO Client

### Backend

- Node.js
- Express.js
- Socket.IO
- Worker Threads
- REST APIs

### Database

- MongoDB
- Mongoose

### Security & File Processing

- JWT Authentication
- Password Hashing
- SHA-256 Checksum
- Chunked File Transfer
- HTTP Range Requests
- File Streaming

---

## 🏗️ Project Architecture

```text
User
 │
 ▼
Frontend
 │
 ├── Login / Register
 ├── Upload / Download
 ├── File Sharing
 └── Analytics
 │
 ▼
Node.js + Express Backend
 │
 ├── JWT Authentication
 ├── REST APIs
 ├── Socket.IO
 ├── Worker Thread Pool
 └── File Processing
 │
 ├───────────────┐
 ▼               ▼
MongoDB       File Storage
(Metadata)    storage/uploads/
              storage/temp_chunks/
```

---

## 📤 File Upload Workflow

```text
Select File
    ↓
File is divided into chunks
    ↓
Chunks are uploaded
    ↓
Temporary chunks are stored
    ↓
Worker Thread processes the task
    ↓
Chunks are merged
    ↓
SHA-256 checksum is generated
    ↓
File is verified
    ↓
Final file is stored
```

The project supports resumable uploads, so an interrupted large-file upload can continue from the available chunks instead of starting completely from the beginning.

---

## ⚙️ Worker Thread Pool

The backend uses multiple Node.js Worker Threads for processing file-related tasks.

### Example

```text
Worker 0
Worker 1
Worker 2
Worker 3
```

A **Least-Loaded Worker Policy** is used to distribute tasks among workers based on their current workload.

The Admin Console can display:

- Worker status
- Active tasks
- Total tasks handled
- Worker activity

---

## 🔗 File Sharing

Users can select a file and share it with another registered platform user.

```text
Select File
    ↓
Select Target User
    ↓
Configure Sharing Access
    ↓
File becomes available to Target User
```

---

## 🗄️ Database & Storage

MongoDB stores application metadata such as:

- User information
- File information
- Sharing information
- File status
- Checksum information

The actual uploaded files are stored on the server's file system:

```text
storage/uploads/
```

Temporary upload chunks are stored in:

```text
storage/temp_chunks/
```

---

## 📊 Admin Console

The Admin Console provides system monitoring such as:

- Server CPU Load
- Server RAM Usage
- Total Platform Users
- Total Disk Storage
- Worker Thread Status
- Worker Task Statistics
- Live Server Console Logs

---

## 📈 Analytics

The Analytics dashboard provides information about:

- Total Transfer Tasks
- Uploaded Volume
- Transfer Success Ratio
- Upload Speed
- Download Speed
- Storage Distribution

---

## 🔐 Authentication

The application uses JWT (JSON Web Token) based authentication.

Protected routes verify the user's token before providing access to protected resources.

Users can have different roles such as:

- Standard User
- Admin

---

## 🚀 Running the Project

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file:

```env
PORT=5000

MONGODB_URI=mongodb://localhost:27017/file_sharing_platform

JWT_SECRET=your_secret_key

JWT_EXPIRES_IN=7d

UPLOAD_DIR=storage/uploads

TEMP_DIR=storage/temp_chunks

LOG_DIR=logs

MAX_WORKERS=4
```

**Never upload the actual `.env` file or secret credentials to GitHub.**

### 3. Start the Server

```bash
npm run dev
```

The application will be available at:

```text
http://localhost:5000
```

---

## 📁 Project Structure

```text
file_sharing_system/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── events/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── workers/
│   └── server.js
│
├── frontend/
│   ├── index.html
│   ├── app.js
│   ├── auth.js
│   └── style.css
│
├── storage/
│   ├── uploads/
│   └── temp_chunks/
│
├── logs/
│
├── tests/
│
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

---

## 👥 Group Project

This project was developed as a group project by:

| Name | Roll No. |
|---|---|
| Abir Soren | 23CS8167 |
| Sneha Saha | 23CS8168 |
| Mampi Mahato | 23CS8169 |

---

## 🎯 Objective

The main objective of FileSphere is to provide a secure, reliable, and efficient platform for sharing large files while demonstrating:

- Event-driven architecture
- Concurrent file processing
- Worker Thread Pool
- Resumable file transfer
- File integrity verification
- Secure authentication
- Real-time monitoring
- Database integration

---

## 📌 Project Type

**Academic Group Project**

**Project Name:** FileSphere

**Domain:** File Sharing / Distributed File Processing

**Architecture:** Event-Driven Client-Server Architecture