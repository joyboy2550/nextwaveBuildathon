import express from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import Joi from 'joi';
import {
  bookmarkOpportunity,
  removeBookmark,
  getUserBookmarks,
  isBookmarked,
  areBookmarked,
} from '../services/bookmarkService.js';

const router = express.Router();

const objectIdPattern = /^[a-fA-F0-9]{24}$/;
const bookmarkCreateSchema = Joi.object({
  opportunityId: Joi.string().pattern(objectIdPattern).required(),
  notes: Joi.string().allow('').max(1000).optional(),
  tags: Joi.array().items(Joi.string().max(50)).max(20).optional(),
});

// Get user's bookmarks (protected)
router.get('/my-bookmarks', authenticateToken, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const skip = parseInt(req.query.skip) || 0;

    const result = await getUserBookmarks(req.user.userId, limit, skip);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: { code: 'BOOKMARKS_FETCH_FAILED', message: 'Failed to fetch bookmarks', details: error.message, requestId: req.id } });
  }
});

// Check if opportunity is bookmarked (protected)
router.get('/check/:opportunityId', authenticateToken, async (req, res) => {
  try {
    const { opportunityId } = req.params;
    if (!objectIdPattern.test(opportunityId)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid opportunityId', details: null, requestId: req.id } });
    }
    const bookmarked = await isBookmarked(req.user.userId, opportunityId);
    res.json({ bookmarked });
  } catch (error) {
    res.status(500).json({ error: { code: 'BOOKMARK_CHECK_FAILED', message: 'Failed to check bookmark', details: error.message, requestId: req.id } });
  }
});

// Batch check bookmarks (protected)
router.post('/check-batch', authenticateToken, async (req, res) => {
  try {
    const { opportunityIds } = req.body;
    if (!Array.isArray(opportunityIds) || opportunityIds.length === 0) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'opportunityIds must be a non-empty array', details: null, requestId: req.id } });
    }
    
    // Validate all IDs
    const invalidIds = opportunityIds.filter(id => !objectIdPattern.test(id));
    if (invalidIds.length > 0) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid opportunityIds', details: null, requestId: req.id } });
    }
    
    // Limit batch size to prevent abuse
    const idsToCheck = opportunityIds.slice(0, 100);
    const results = await areBookmarked(req.user.userId, idsToCheck);
    res.json({ bookmarks: results });
  } catch (error) {
    res.status(500).json({ error: { code: 'BOOKMARK_BATCH_CHECK_FAILED', message: 'Failed to check bookmarks', details: error.message, requestId: req.id } });
  }
});

// Add bookmark (protected)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { error, value } = bookmarkCreateSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
    }
    const { opportunityId, notes, tags } = value;

    const bookmark = await bookmarkOpportunity(req.user.userId, opportunityId, notes, tags);
    res.status(201).json(bookmark);
  } catch (error) {
    const code = error.message === 'Already bookmarked' ? 'BOOKMARK_EXISTS' : 'BOOKMARK_CREATE_FAILED';
    const status = error.message === 'Already bookmarked' ? 409 : 500;
    res.status(status).json({ error: { code, message: error.message, details: null, requestId: req.id } });
  }
});

// Remove bookmark (protected)
router.delete('/:opportunityId', authenticateToken, async (req, res) => {
  try {
    const { opportunityId } = req.params;
    if (!objectIdPattern.test(opportunityId)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid opportunityId', details: null, requestId: req.id } });
    }
    await removeBookmark(req.user.userId, opportunityId);
    res.json({ message: 'Bookmark removed' });
  } catch (error) {
    res.status(500).json({ error: { code: 'BOOKMARK_DELETE_FAILED', message: 'Failed to remove bookmark', details: error.message, requestId: req.id } });
  }
});

export default router;