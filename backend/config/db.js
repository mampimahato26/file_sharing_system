const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/file_sharing_platform');
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`\x1b[31m[Database Error] MongoDB Connection Failed: ${error.message}\x1b[0m`);
    console.warn(`\x1b[33m[Warning] Running without a live MongoDB connection! Please start MongoDB locally or configure MONGODB_URI in your .env file.\x1b[0m`);
    return null;
  }
};

module.exports = connectDB;
