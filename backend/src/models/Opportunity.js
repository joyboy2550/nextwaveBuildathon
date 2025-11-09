import mongoose from 'mongoose';

const opportunitySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    summary: String,
    type: {
      type: String,
      enum: ['job', 'internship', 'hackathon'],
      required: true,
      index: true,
    },
    company: String,
    location: {
      type: String,
      index: true,
    },
    remote: {
      type: Boolean,
      default: false,
    },
    domain: {
      type: String,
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
      index: true,
    },
    salary: String,
    deadline: Date,
    url: {
      type: String,
      unique: true,
      required: true,
    },
    source: {
      type: String,
      enum: ['linkedin', 'devpost', 'internshala', 'remoteok', 'hackerearth', 'glassdoor', 'indeed', 'unstop', 'google', 'microsoft', 'manual'],
      default: 'manual',
    },
    requirements: [String],
    benefits: [String],
    embedding: {
      type: [Number],
      select: false,
    },
    likes: {
      type: Number,
      default: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound indexes for common filter combinations
opportunitySchema.index({ type: 1, domain: 1, createdAt: -1 });
opportunitySchema.index({ type: 1, remote: 1, createdAt: -1 });
opportunitySchema.index({ domain: 1, remote: 1, createdAt: -1 });
opportunitySchema.index({ type: 1, domain: 1, remote: 1, createdAt: -1 });

export default mongoose.model('Opportunity', opportunitySchema);