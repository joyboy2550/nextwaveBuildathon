import mongoose from 'mongoose';

const serpResultSchema = new mongoose.Schema(
  {
    query: {
      type: String,
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['devpost', 'internshala', 'remoteok', 'linkedin', 'unstop', 'hackerearth', 'google', 'microsoft', 'indeed', 'glassdoor', 'generic'],
      required: true,
      index: true,
    },
    opportunityType: {
      type: String,
      enum: ['job', 'internship', 'hackathon', 'unknown'],
      default: 'unknown',
      index: true,
    },
    url: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    snippet: {
      type: String,
      default: '',
    },
    rank: {
      type: Number,
      default: 0,
    },
    discoveredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ['discovered', 'queued', 'scraped', 'failed', 'skipped'],
      default: 'discovered',
      index: true,
    },
    scrapedAt: Date,
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
    },
    errorMessage: String,
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// Indexes for efficient querying
serpResultSchema.index({ source: 1, status: 1, discoveredAt: -1 });
serpResultSchema.index({ query: 1, discoveredAt: -1 });
serpResultSchema.index({ status: 1, discoveredAt: -1 }); // For finding queued items

export default mongoose.model('SerpResult', serpResultSchema);

