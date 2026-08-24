const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'File display name is required'],
      trim: true,
    },
    fileNameOnDisk: {
      type: String,
      required: [true, 'Disk file name is required'],
      unique: true,
    },
    size: {
      type: Number,
      required: [true, 'File size is required'],
    },
    type: {
      type: String,
      default: 'application/octet-stream',
    },
    path: {
      type: String,
      required: [true, 'Storage path is required'],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner is required'],
    },
    sha256: {
      type: String,
      default: '',
    },
    isCompressed: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['processing', 'completed', 'failed'],
      default: 'processing',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('File', fileSchema);
