import express from 'express';
import { runScrapersManually, getScraperStatus } from '../jobs/scraper-job.js';
import ScrapingLog from '../models/ScrapingLog.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

/**
 * GET /api/scrapers/status
 * Get current scraper status and last run info
 */
router.get('/status', async (req, res) => {
  try {
    const status = getScraperStatus();

    // Get last scrape from each source
    const lastScrapes = await ScrapingLog.find()
      .sort({ timestamp: -1 })
      .limit(3)
      .lean();

    res.json({
      status,
      lastScrapes,
    });
  } catch (error) {
    res.status(500).json({ error: { code: 'SCRAPER_LOGS_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

/**
 * GET /api/scrapers/logs
 * Get scraping logs with pagination
 */
router.get('/logs', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const source = req.query.source; // Optional filter

    const query = source ? { source } : {};
    const skip = (page - 1) * limit;

    const logs = await ScrapingLog.find(query)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await ScrapingLog.countDocuments(query);

    res.json({
      logs,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ error: { code: 'SCRAPER_LOGS_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

/**
 * POST /api/scrapers/run
 * Manually trigger all scrapers (requires auth)
 */
router.post('/run', authenticateToken, async (req, res) => {
  try {
    // Optional: Check if user is admin
    // For now, allow any authenticated user
    const result = await runScrapersManually();

    res.json({
      message: 'Scrapers triggered',
      ...result,
    });
  } catch (error) {
    res.status(500).json({ error: { code: 'SCRAPER_RUN_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

/**
 * POST /api/scrapers/run/:source
 * Manually trigger a specific scraper (requires auth)
 */
router.post('/run/:source', authenticateToken, async (req, res) => {
  try {
    const { source } = req.params;

    // Validate source
    const validSources = ['devpost', 'internshala', 'remoteok', 'unstop', 'google', 'microsoft'];
    if (!validSources.includes(source)) {
      return res
        .status(400)
        .json({ error: `Invalid source. Must be one of: ${validSources.join(', ')}` });
    }

    const { default: ScraperManager } = await import('../scrapers/index.js');
    const scraperManager = new ScraperManager();
    const result = await scraperManager.runByName(source);

    res.json({
      message: `${source} scraper triggered`,
      status: result.success ? 'success' : 'failed',
      result,
    });
  } catch (error) {
    res.status(500).json({ error: { code: 'SCRAPER_RUN_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

/**
 * GET /api/scrapers/stats
 * Get scraper statistics summary
 */
router.get('/stats', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const since = new Date();
    since.setDate(since.getDate() - days);

    const logs = await ScrapingLog.find({
      timestamp: { $gte: since },
    }).lean();

    const stats = {
      period: `Last ${days} days`,
      since: since.toISOString(),
      totalRuns: logs.length,
      successfulRuns: logs.filter((l) => l.status === 'success').length,
      failedRuns: logs.filter((l) => l.status === 'failure').length,
      totalOpportunitiesScraped: logs.reduce((sum, l) => sum + (l.totalScraped || 0), 0),
      totalNewOpportunities: logs.reduce((sum, l) => sum + (l.totalNew || 0), 0),
      totalDuplicates: logs.reduce((sum, l) => sum + (l.totalDuplicates || 0), 0),
      bySource: {},
    };

    // Group by source
    for (const source of ['devpost', 'internshala', 'remoteok', 'unstop', 'google', 'microsoft']) {
      const sourceLogs = logs.filter((l) => l.source === source);
      stats.bySource[source] = {
        runs: sourceLogs.length,
        successful: sourceLogs.filter((l) => l.status === 'success').length,
        scraped: sourceLogs.reduce((sum, l) => sum + (l.totalScraped || 0), 0),
        new: sourceLogs.reduce((sum, l) => sum + (l.totalNew || 0), 0),
        avgDuration: sourceLogs.length
          ? Math.round(
              sourceLogs.reduce((sum, l) => sum + (l.durationMs || 0), 0) /
                sourceLogs.length
            )
          : 0,
      };
    }

    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: { code: 'SCRAPER_STATS_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

/**
 * GET /api/scrapers/queue-stats
 * Get email queue statistics
 */
router.get('/queue-stats', authenticateToken, async (req, res) => {
  try {
    const { getQueueStats } = await import('../services/emailQueue.js');
    const stats = await getQueueStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: { code: 'QUEUE_STATS_FAILED', message: error.message, details: null, requestId: req.id } });
  }
});

export default router;