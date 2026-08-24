# FileSphere — Event-Driven File Sharing Platform

FileSphere is a full-stack, event-driven file sharing platform designed for reliable and efficient transfer of large files.

The system supports user authentication, large-file uploads, resumable/chunked transfers, file sharing, checksum verification, real-time transfer updates, worker-thread based processing, analytics, and an administrative monitoring console.

---

## 👥 Group Project

This project was developed as a group project by:

| Name | Roll Number |
|---|---|
| Abir Soren | 23CS8167 |
| Sneha Saha | 23CS8168 |
| Mampi Mahato | 23CS8169 |

---

## 🚀 Key Features

- User registration and login
- JWT-based authentication
- Role-based access control
- User and Admin roles
- Large file upload support
- Chunked and resumable file uploads
- Chunk-based file processing
- Resumable downloads using HTTP Range Requests
- File sharing between platform users
- Sharing permission management
- SHA-256 checksum generation and verification
- File integrity verification
- Event-driven backend processing
- Node.js Worker Thread Pool
- Least-loaded worker selection policy
- Worker status monitoring
- Automatic worker recovery
- Real-time communication using Socket.IO
- Active transfer monitoring
- Analytics dashboard
- Admin monitoring console
- Server CPU and RAM monitoring
- Platform user monitoring
- Total disk storage monitoring
- Live server console logs
- File metadata management using MongoDB
- Local server-side file storage

---

## 🛠️ Technology Stack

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
- JWT Authentication
- REST APIs

### Database

- MongoDB
- Mongoose ODM

### Security

- JSON Web Tokens (JWT)
- Password hashing
- Role-based authorization
- Protected API routes
- SHA-256 checksum verification

### File Processing

- Chunked uploads
- Resumable uploads
- Stream-based file handling
- HTTP Range Requests
- Worker Thread Pool
- SHA-256 hashing

---

# 🏗️ System Architecture

The application follows a client-server architecture.

```text
                    ┌─────────────────────┐
                    │      Frontend       │
                    │ HTML / CSS / JS     │
                    └──────────┬──────────┘
                               │
                         HTTP / Socket.IO
                               │
                               ▼
                    ┌─────────────────────┐
                    │   Express Server    │
                    │    Node.js Backend  │
                    └──────────┬──────────┘
                               │
             ┌─────────────────┼─────────────────┐
             │                 │                 │
             ▼                 ▼                 ▼
       Authentication      File APIs        Socket.IO
             │                 │                 │
             ▼                 ▼                 ▼
          MongoDB       Worker Thread Pool   Real-time
             │                 │             Updates
             │                 ▼
             │          File Processing
             │                 │
             │                 ▼
             │         Local File Storage
             │
             ▼
        User Metadata