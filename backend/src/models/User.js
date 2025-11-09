import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true, // unique already creates an index
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    password: {
      type: String,
      required: true,
      select: false,
      minlength: 6,
    },
    firstName: String,
    lastName: String,
    profile: {
      bio: String,
      skills: [String],
      preferredDomains: {
        type: [String],
        enum: [
          'software-engineering',
          'data-science',
          'machine-learning',
          'product',
          'design',
          'marketing',
          'sales',
          'finance',
          'other',
        ],
      },
      preferredTypes: {
        type: [String],
        enum: ['job', 'internship', 'hackathon'],
      },
      preferredLocations: [String],
      remoteOnly: {
        type: Boolean,
        default: false,
      },
    },
    emailNotifications: {
      enabled: {
        type: Boolean,
        default: true,
      },
      dailyDigest: {
        type: Boolean,
        default: true,
      },
      deadlineAlerts: {
        type: Boolean,
        default: true,
      },
      newMatches: {
        type: Boolean,
        default: true,
      },
      frequency: {
        type: String,
        enum: ['daily', 'weekly', 'never'],
        default: 'daily',
      },
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    verificationToken: String,
    verificationTokenExpires: Date,
    resetPasswordToken: String,
    resetPasswordTokenExpires: Date,
    lastLogin: Date,
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Index for efficient queries
// Note: email index is automatically created by unique: true above
userSchema.index({ createdAt: -1 });

export default mongoose.model('User', userSchema);