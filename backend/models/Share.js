const mongoose = require('mongoose');

const shareSchema = new mongoose.Schema(
  {
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      required: [true, 'File reference is required'],
    },
    sharedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Shared By user reference is required'],
    },
    sharedWith: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Shared With user reference is required'],
    },
    permission: {
      type: String,
      enum: ['read', 'write', 'modify'],
      default: 'read',
    },
  },
  { timestamps: true }
);

// Prevent duplicate shares for the same file and user combination
shareSchema.index({ file: 1, sharedWith: 1 }, { unique: true });

module.exports = mongoose.model('Share', shareSchema);
