import express from 'express';
import bcrypt from 'bcryptjs';
import Joi from 'joi';
import User from '../models/User.js';
import { authenticateToken, generateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string()
    .min(8)
    .pattern(/^(?=.*[A-Za-z])(?=.*\d)[^\s]{8,}$/)
    .required(),
  firstName: Joi.string().optional(),
  lastName: Joi.string().optional(),
  // Profile fields for personalization
  skills: Joi.array().items(Joi.string()).optional(),
  preferredDomains: Joi.array()
    .items(Joi.string().valid(
      'software-engineering',
      'data-science',
      'machine-learning',
      'product',
      'design',
      'marketing',
      'sales',
      'finance',
      'other'
    ))
    .optional(),
  preferredTypes: Joi.array()
    .items(Joi.string().valid('job', 'internship', 'hackathon'))
    .optional(),
  preferredLocations: Joi.array().items(Joi.string()).optional(),
  remoteOnly: Joi.boolean().optional(),
  careerGoals: Joi.string().optional(), // Free text for career goals
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const updateProfileSchema = Joi.object({
  firstName: Joi.string().optional(),
  lastName: Joi.string().optional(),
  skills: Joi.array().items(Joi.string()).optional(),
  preferredDomains: Joi.array()
    .items(Joi.string().valid(
      'software-engineering',
      'data-science',
      'machine-learning',
      'product',
      'design',
      'marketing',
      'sales',
      'finance',
      'other'
    ))
    .optional(),
  preferredTypes: Joi.array()
    .items(Joi.string().valid('job', 'internship', 'hackathon'))
    .optional(),
  preferredLocations: Joi.array().items(Joi.string()).optional(),
  remoteOnly: Joi.boolean().optional(),
});

// Register
router.post('/register', async (req, res) => {
  try {
    const { error, value } = registerSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
    }

    const { 
      email, 
      password, 
      firstName, 
      lastName,
      skills,
      preferredDomains,
      preferredTypes,
      preferredLocations,
      remoteOnly,
      careerGoals,
    } = value;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: { code: 'USER_EXISTS', message: 'User already exists', details: null, requestId: req.id } });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Build profile object - always create it so it can be updated later
    const profile = {};
    // Always include these fields (even if empty) so the profile structure exists
    if (skills && Array.isArray(skills)) profile.skills = skills.length > 0 ? skills : [];
    if (preferredDomains && Array.isArray(preferredDomains)) profile.preferredDomains = preferredDomains.length > 0 ? preferredDomains : [];
    if (preferredTypes && Array.isArray(preferredTypes)) profile.preferredTypes = preferredTypes.length > 0 ? preferredTypes : [];
    if (preferredLocations && Array.isArray(preferredLocations)) profile.preferredLocations = preferredLocations.length > 0 ? preferredLocations : [];
    if (remoteOnly !== undefined) profile.remoteOnly = remoteOnly;
    if (careerGoals && careerGoals.trim()) profile.bio = careerGoals.trim(); // Store career goals in bio field

    // Create user - always include profile structure (even if mostly empty)
    const user = new User({
      email,
      password: hashedPassword,
      firstName: firstName?.trim() || undefined,
      lastName: lastName?.trim() || undefined,
      profile: profile, // Always include profile (will be initialized with empty arrays if needed)
    });

    await user.save();

    // Generate token
    const token = generateToken(user._id.toString(), user.email);

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      token,
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: { code: 'REGISTRATION_FAILED', message: 'Registration failed', details: error.message, requestId: req.id } });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { error, value } = loginSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
    }

    const { email, password } = value;

    // Find user
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials', details: null, requestId: req.id } });
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials', details: null, requestId: req.id } });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Generate token
    const token = generateToken(user._id.toString(), user.email);

    res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: { code: 'LOGIN_FAILED', message: 'Login failed', details: error.message, requestId: req.id } });
  }
});

// Get profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found', details: null, requestId: req.id } });
    }

    res.json({
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        profile: user.profile,
        emailNotifications: user.emailNotifications,
        isVerified: user.isVerified,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: { code: 'PROFILE_FETCH_FAILED', message: 'Failed to get profile', details: error.message, requestId: req.id } });
  }
});

// Update profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { error, value } = updateProfileSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      {
        firstName: value.firstName || undefined,
        lastName: value.lastName || undefined,
        'profile.skills': value.skills || undefined,
        'profile.preferredDomains': value.preferredDomains || undefined,
        'profile.preferredTypes': value.preferredTypes || undefined,
        'profile.preferredLocations': value.preferredLocations || undefined,
        'profile.remoteOnly': value.remoteOnly !== undefined ? value.remoteOnly : undefined,
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found', details: null, requestId: req.id } });
    }

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        profile: user.profile,
      },
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: { code: 'PROFILE_UPDATE_FAILED', message: 'Failed to update profile', details: error.message, requestId: req.id } });
  }
});

// Update email notification preferences
router.put('/preferences', authenticateToken, async (req, res) => {
  try {
    const { dailyDigest, deadlineAlerts, newMatches, frequency, enabled } = req.body;

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      {
        'emailNotifications.dailyDigest': dailyDigest !== undefined ? dailyDigest : undefined,
        'emailNotifications.deadlineAlerts': deadlineAlerts !== undefined ? deadlineAlerts : undefined,
        'emailNotifications.newMatches': newMatches !== undefined ? newMatches : undefined,
        'emailNotifications.frequency': frequency || undefined,
        'emailNotifications.enabled': enabled !== undefined ? enabled : undefined,
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found', details: null, requestId: req.id } });
    }

    res.json({
      message: 'Preferences updated successfully',
      emailNotifications: user.emailNotifications,
    });
  } catch (error) {
    console.error('Update preferences error:', error);
    res.status(500).json({ error: { code: 'PREFERENCES_UPDATE_FAILED', message: 'Failed to update preferences', details: error.message, requestId: req.id } });
  }
});

// Logout (token invalidation on client side)
router.post('/logout', authenticateToken, (req, res) => {
  // In a real app, you might want to blacklist the token
  res.json({ message: 'Logout successful' });
});

export default router;