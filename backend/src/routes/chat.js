import express from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { chatWithGemini } from '../config/openai.js';

const router = express.Router();

/**
 * POST /api/chat
 * Chat with Gemini AI assistant
 * Body: { message: string, conversationHistory?: array }
 */
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { message, conversationHistory = [] } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        error: {
          code: 'INVALID_MESSAGE',
          message: 'Message is required and must be a non-empty string',
        },
      });
    }

    // Limit conversation history to last 10 messages (to avoid token limits)
    const recentHistory = conversationHistory.slice(-10);

    // Call Gemini AI
    const response = await chatWithGemini(message, recentHistory, req.user);

    res.json({
      response: response.text,
      conversationId: req.id, // Use request ID as conversation identifier
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({
      error: {
        code: 'CHAT_FAILED',
        message: 'Failed to process chat message',
        details: error.message,
      },
    });
  }
});

export default router;

