const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../services/logger');

// Generate JWT Helper
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'super_secret_key_viva_project_2026', {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

/**
 * Register a new user
 */
exports.registerUser = async (req, res) => {
  try {
    const { username, email, password, role } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide username, email and password' });
    }

    // Check if user already exists
    const userExists = await User.findOne({ $or: [{ email }, { username }] });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User with this email or username already exists' });
    }

    // Create user (role can be specified for testing, but default is 'user')
    const user = await User.create({
      username,
      email,
      password,
      role: role || 'user',
    });

    logger.success(`New user registered: ${username} (${email})`);

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        token: generateToken(user._id),
      },
    });
  } catch (error) {
    logger.error('Registration failed:', error.message);
    res.status(500).json({ success: false, message: 'Server error during registration' });
  }
};

/**
 * Login user
 */
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Check password match
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    logger.success(`User logged in: ${user.username}`);

    res.status(200).json({
      success: true,
      data: {
        _id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        token: generateToken(user._id),
      },
    });
  } catch (error) {
    logger.error('Login failed:', error.message);
    res.status(500).json({ success: false, message: 'Server error during login' });
  }
};

/**
 * Get current user profile
 */
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    logger.error('Get profile failed:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching user profile' });
  }
};

/**
 * Get users list (helper endpoint for sharing and admin views)
 */
exports.getUsers = async (req, res) => {
  try {
    // Return all users (excluding current user and sensitive data)
    const users = await User.find({ _id: { $ne: req.user._id } }).select('username email role');
    res.status(200).json({ success: true, data: users });
  } catch (error) {
    logger.error('Get users list failed:', error.message);
    res.status(500).json({ success: false, message: 'Server error fetching users list' });
  }
};
