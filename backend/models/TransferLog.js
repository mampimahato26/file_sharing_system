const mongoose = require('mongoose');

const transferLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
    },
    fileName: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      enum: ['upload', 'download'],
      required: true,
    },
    speed: {
      type: Number, // In Bytes per second
      required: true,
    },
    duration: {
      type: Number, // In seconds
      required: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed'],
      default: 'success',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TransferLog', transferLogSchema);
