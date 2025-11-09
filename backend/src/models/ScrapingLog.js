import mongoose from 'mongoose';

const scrapingLogSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['devpost', 'internshala', 'remoteok', 'angellist', 'hackerearth', 'unstop', 'google', 'microsoft', 'discovery'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['success', 'failure', 'partial'],
      required: true,
    },
    totalScraped: {
      type: Number,
      default: 0,
    },
    totalNew: {
      type: Number,
      default: 0,
    },
    totalDuplicates: {
      type: Number,
      default: 0,
    },
    totalErrors: {
      type: Number,
      default: 0,
    },
    durationMs: {
      type: Number,
    },
    errorMessage: String,
    details: {
      pagesProcessed: Number,
      itemsProcessed: Number,
      fuzzyMatches: Number,
      urlMatches: Number,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

// Index for querying recent scrapes
scrapingLogSchema.index({ source: 1, timestamp: -1 });

export default mongoose.model('ScrapingLog', scrapingLogSchema);