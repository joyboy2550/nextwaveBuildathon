import express from 'express';
import { runDiscoveryManually, getDiscoveryStatus } from '../jobs/discovery-job.js';
import discoveryService from '../services/discoveryService.js';
import SerpResult from '../models/SerpResult.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

/**
 * GET /api/discovery/status
 * Get current discovery service status
 */
router.get('/status', async (req, res) => {
  try {
    const status = getDiscoveryStatus();
    
    // Get recent discovery stats
    const recentDiscoveries = await SerpResult.find()
      .sort({ discoveredAt: -1 })
      .limit(10)
      .lean();

    res.json({
      status,
      recentDiscoveries: recentDiscoveries.map(item => ({
        id: item._id,
        url: item.url,
        title: item.title,
        source: item.source,
        status: item.status,
        discoveredAt: item.discoveredAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_STATUS_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * GET /api/discovery/stats
 * Get discovery statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const stats = await discoveryService.getStats(days);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_STATS_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * GET /api/discovery/urls
 * Get discovered URLs (with pagination and filters)
 */
router.get('/urls', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const status = req.query.status; // Optional filter: discovered, queued, scraped, failed
    const source = req.query.source; // Optional filter
    const skip = (page - 1) * limit;

    const query = {};
    if (status) query.status = status;
    if (source) query.source = source;

    const [urls, total] = await Promise.all([
      SerpResult.find(query)
        .sort({ discoveredAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SerpResult.countDocuments(query),
    ]);

    res.json({
      urls,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_URLS_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * GET /api/discovery/queued
 * Get URLs queued for scraping
 */
router.get('/queued', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const queuedUrls = await discoveryService.getQueuedUrls(limit);
    res.json({
      count: queuedUrls.length,
      urls: queuedUrls,
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_QUEUED_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * POST /api/discovery/run
 * Manually trigger discovery process (requires auth)
 */
router.post('/run', authenticateToken, async (req, res) => {
  try {
    const result = await runDiscoveryManually();
    res.json({
      message: 'Discovery triggered',
      ...result,
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_RUN_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * POST /api/discovery/process-queue
 * Process queued URLs through scrapers (requires auth)
 */
router.post('/process-queue', authenticateToken, async (req, res) => {
  try {
    const { processQueuedUrls } = await import('../services/scraperQueue.js');
    const result = await processQueuedUrls(req.body.batchSize || 100);
    res.json({
      message: 'Queue processing triggered',
      ...result,
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'QUEUE_PROCESSING_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * PUT /api/discovery/urls/:id/status
 * Update status of a discovered URL (requires auth)
 */
router.put('/urls/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, opportunityId, errorMessage } = req.body;

    const validStatuses = ['discovered', 'queued', 'scraped', 'failed', 'skipped'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ 
        error: { 
          code: 'INVALID_STATUS', 
          message: `Status must be one of: ${validStatuses.join(', ')}`, 
          details: null, 
          requestId: req.id 
        } 
      });
    }

    const update = { status };
    if (status === 'scraped' && opportunityId) {
      update.scrapedAt = new Date();
      update.opportunityId = opportunityId;
    }
    if (status === 'failed' && errorMessage) {
      update.errorMessage = errorMessage;
    }

    const serpResult = await SerpResult.findByIdAndUpdate(id, update, { new: true });

    if (!serpResult) {
      return res.status(404).json({ 
        error: { 
          code: 'NOT_FOUND', 
          message: 'Discovery result not found', 
          details: null, 
          requestId: req.id 
        } 
      });
    }

    res.json({
      message: 'Status updated',
      serpResult,
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_UPDATE_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

/**
 * DELETE /api/discovery/urls/:id
 * Delete a discovered URL (requires auth)
 */
router.delete('/urls/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const serpResult = await SerpResult.findByIdAndDelete(id);

    if (!serpResult) {
      return res.status(404).json({ 
        error: { 
          code: 'NOT_FOUND', 
          message: 'Discovery result not found', 
          details: null, 
          requestId: req.id 
        } 
      });
    }

    res.json({
      message: 'Discovery result deleted',
    });
  } catch (error) {
    res.status(500).json({ 
      error: { 
        code: 'DISCOVERY_DELETE_FAILED', 
        message: error.message, 
        details: null, 
        requestId: req.id 
      } 
    });
  }
});

export default router;

