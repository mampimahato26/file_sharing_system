require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../backend/models/User');
const File = require('../backend/models/File');
const Share = require('../backend/models/Share');
const TransferLog = require('../backend/models/TransferLog');
const UploadSession = require('../backend/models/UploadSession');

const seedData = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/file_sharing_platform';
    console.log(`Connecting to MongoDB at: ${mongoUri}...`);
    await mongoose.connect(mongoUri);
    console.log('Connected to Database. Cleaning collections...');

    // Clean old data
    await User.deleteMany({});
    await File.deleteMany({});
    await Share.deleteMany({});
    await TransferLog.deleteMany({});
    await UploadSession.deleteMany({});

    // Ensure physical uploads directory exists and write dummy files
    const fs = require('fs');
    const path = require('path');
    const uploadDir = path.resolve(__dirname, '../storage/uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    fs.writeFileSync(path.join(uploadDir, 'mock_syllabus_file_id.pdf'), 'Dummy PDF Content for Internet Technologies Syllabus');
    fs.writeFileSync(path.join(uploadDir, 'mock_vacation_pic.png'), 'Dummy PNG Image Bytes');
    fs.writeFileSync(path.join(uploadDir, 'mock_codebase.zip'), 'Dummy ZIP Archive Content');
    fs.writeFileSync(path.join(uploadDir, 'mock_audio.mp3'), 'Dummy MP3 Audio Stream Content');
    console.log('Created physical mock files on local disk.');

    console.log('Inserting seed users...');
    
    // Create Users
    const admin = await User.create({
      username: 'admin',
      email: 'admin@platform.com',
      password: 'password123',
      role: 'admin'
    });

    const alice = await User.create({
      username: 'alice',
      email: 'alice@platform.com',
      password: 'password123',
      role: 'user'
    });

    const bob = await User.create({
      username: 'bob',
      email: 'bob@platform.com',
      password: 'password123',
      role: 'user'
    });

    console.log(`Users Created:
    - Admin: admin@platform.com (pw: password123)
    - User 1: alice@platform.com (pw: password123)
    - User 2: bob@platform.com (pw: password123)`);

    console.log('Inserting seed files...');

    // Create File records (assume physical files exist or mock paths)
    const file1 = await File.create({
      name: 'Internet_Technologies_Syllabus.pdf',
      fileNameOnDisk: 'mock_syllabus_file_id.pdf',
      size: 1542300, // ~1.5 MB
      type: 'application/pdf',
      path: 'storage/uploads/mock_syllabus_file_id.pdf',
      owner: alice._id,
      sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      status: 'completed'
    });

    const file2 = await File.create({
      name: 'vacation_pic.png',
      fileNameOnDisk: 'mock_vacation_pic.png',
      size: 5214000, // ~5.2 MB
      type: 'image/png',
      path: 'storage/uploads/mock_vacation_pic.png',
      owner: bob._id,
      sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      status: 'completed'
    });

    const file3 = await File.create({
      name: 'Project_Codebase.zip',
      fileNameOnDisk: 'mock_codebase.zip',
      size: 142500000, // ~142.5 MB
      type: 'application/zip',
      path: 'storage/uploads/mock_codebase.zip',
      owner: alice._id,
      sha256: 'b4bc9081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      status: 'completed'
    });

    const file4 = await File.create({
      name: 'lecture_audio.mp3',
      fileNameOnDisk: 'mock_audio.mp3',
      size: 45000000, // ~45 MB
      type: 'audio/mpeg',
      path: 'storage/uploads/mock_audio.mp3',
      owner: admin._id,
      sha256: 'c3c0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      status: 'completed'
    });

    console.log('Inserting seed file share configurations...');

    // Share configs
    await Share.create({
      file: file1._id,
      sharedBy: alice._id,
      sharedWith: bob._id,
      permission: 'read'
    });

    await Share.create({
      file: file3._id,
      sharedBy: alice._id,
      sharedWith: bob._id,
      permission: 'modify'
    });

    await Share.create({
      file: file2._id,
      sharedBy: bob._id,
      sharedWith: alice._id,
      permission: 'write'
    });

    console.log('Inserting mock Transfer speed logs...');
    // Seed historic logs (simulating transfers over time for Chart.js analytics graphs)
    const logs = [];
    const oneDay = 24 * 60 * 60 * 1000;
    const now = Date.now();

    // Create 15 days of upload/download records with varying speeds
    for (let i = 15; i >= 1; i--) {
      const logDate = new Date(now - i * oneDay);
      
      // Upload logs
      logs.push({
        user: alice._id,
        file: file1._id,
        fileName: 'Project_Phase_1.zip',
        fileSize: 45000000 + Math.round(Math.random() * 20000000),
        type: 'upload',
        speed: 1200000 + Math.round(Math.random() * 800000), // ~1.2MB/s - 2MB/s
        duration: 30 + Math.random() * 20,
        status: 'success',
        createdAt: logDate
      });

      // Download logs
      logs.push({
        user: bob._id,
        file: file3._id,
        fileName: 'Project_Phase_1.zip',
        fileSize: 45000000 + Math.round(Math.random() * 20000000),
        type: 'download',
        speed: 3500000 + Math.round(Math.random() * 2500000), // ~3.5MB/s - 6MB/s
        duration: 8 + Math.random() * 10,
        status: 'success',
        createdAt: new Date(logDate.getTime() + 2 * 60 * 60 * 1000)
      });
    }

    // Add some random failed log entries
    logs.push({
      user: alice._id,
      fileName: 'Broken_Upload_Attempt.avi',
      fileSize: 450000000,
      type: 'upload',
      speed: 0,
      duration: 12,
      status: 'failed',
      createdAt: new Date(now - 3 * oneDay)
    });

    logs.push({
      user: bob._id,
      fileName: 'Project_Codebase.zip',
      fileSize: 142500000,
      type: 'download',
      speed: 0,
      duration: 5,
      status: 'failed',
      createdAt: new Date(now - 1 * oneDay)
    });

    await TransferLog.insertMany(logs);
    console.log('\x1b[32m✔ SUCCESS: Database seeded successfully!\x1b[0m');

  } catch (error) {
    console.error('Database seeding failed:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from DB.');
    process.exit(0);
  }
};

seedData();
