import express from 'express';
import {
  createOpportunity,
  getAllOpportunities,
  getOpportunityById,
  searchByEmbedding,
  updateOpportunity,
  deleteOpportunity,
  getPersonalizedRecommendations,
} from '../services/opportunityService.js';
import { parseNaturalLanguageQuery } from '../config/openai.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { DiscoveryService } from '../services/discoveryService.js';
import Joi from 'joi';

const router = express.Router();

// Initialize discovery service for SERP API integration
const discoveryService = new DiscoveryService();

// Helper to check if response can be sent
const canSendResponse = (req, res) => !res.headersSent && !req.timedOut;

const listQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).optional(),
  skip: Joi.number().integer().min(0).optional(),
  type: Joi.string().valid('job', 'internship', 'hackathon').optional(),
  domain: Joi.string().valid(
    'software-engineering',
    'data-science',
    'machine-learning',
    'product',
    'design',
    'marketing',
    'sales',
    'finance',
    'other'
  ).optional(),
  location: Joi.string().max(200).optional(),
  remote: Joi.boolean().optional(),
});

const searchSchema = Joi.object({
  query: Joi.string().min(2).required(),
  limit: Joi.number().integer().min(1).max(50).optional(),
});

const opportunitySchema = Joi.object({
  title: Joi.string().min(3).max(200).required(),
  description: Joi.string().min(10).required(),
  summary: Joi.string().allow('').optional(),
  type: Joi.string().valid('job', 'internship', 'hackathon').required(),
  company: Joi.string().allow('').optional(),
  location: Joi.string().allow('').optional(),
  remote: Joi.boolean().optional(),
  domain: Joi.string().valid(
    'software-engineering',
    'data-science',
    'machine-learning',
    'product',
    'design',
    'marketing',
    'sales',
    'finance',
    'other'
  ).optional(),
  salary: Joi.string().allow('').optional(),
  deadline: Joi.date().optional(),
  url: Joi.string().uri().required(),
  source: Joi.string().optional(),
  requirements: Joi.array().items(Joi.string()).optional(),
  benefits: Joi.array().items(Joi.string()).optional(),
});

// Get all opportunities with filters
router.get('/', async (req, res) => {
  try {
    const { error, value } = listQuerySchema.validate(req.query);
    if (error) {
      if (canSendResponse(req, res)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
      }
      return;
    }
    const limit = Math.min(parseInt(value.limit) || 20, 100);
    const skip = parseInt(value.skip) || 0;
    const filters = {
      type: value.type,
      domain: value.domain,
      location: value.location,
      remote: value.remote === true,
    };

    const result = await getAllOpportunities(filters, limit, skip);
    if (!res.headersSent && !req.timedOut) {
      res.json(result);
    }
  } catch (error) {
    if (!res.headersSent && !req.timedOut) {
      res.status(500).json({ error: { code: 'OPPORTUNITY_LIST_FAILED', message: 'Failed to list opportunities', details: error.message, requestId: req.id } });
    }
  }
});

// Search with natural language query
router.post('/search', async (req, res) => {
  try {
    const { error, value } = searchSchema.validate(req.body);
    if (error) {
      if (canSendResponse(req, res)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
      }
      return;
    }
    const { query } = value;
    const limit = 20;

    // Always try semantic search first (using Gemini embeddings) - this handles all queries including specialized terms
    let semanticResults = [];
    try {
      semanticResults = await searchByEmbedding(query, limit * 2); // Get more results to filter
      console.log(`Semantic search found ${semanticResults.length} results for query: "${query}"`);
    } catch (e) {
      console.error('Semantic search failed:', e.message);
    }

    // Also parse natural language query to get structured filters
    let filters = {};
    try {
      filters = await parseNaturalLanguageQuery(query);
      console.log('Parsed filters:', filters);
    } catch (e) {
      console.error('Query parsing failed:', e.message);
      filters = { keywords: [query] };
    }

    // Ensure keywords array always exists for text-based search
    if (!filters.keywords || !Array.isArray(filters.keywords) || filters.keywords.length === 0) {
      filters.keywords = [query]; // Fallback to original query as keyword
    }

    // If we have structured filters (type, domain, location, remote), get filtered results
    let filteredResults = { opportunities: [], total: 0 };
    const hasFilters = filters.type || filters.domain || filters.location || filters.remote !== undefined;
    
    if (hasFilters) {
      try {
        filteredResults = await getAllOpportunities(filters, limit, 0);
        console.log(`Filtered search found ${filteredResults.opportunities.length} results`);
      } catch (e) {
        console.error('Filtered search failed:', e.message);
      }
    }
    
    // Also do text-based search if we have keywords (for specialized terms like "quantum")
    if (filters.keywords && filters.keywords.length > 0 && semanticResults.length === 0) {
      try {
        // Use text search in title, description, and requirements
        const keywordQuery = filters.keywords.join('|');
        const textSearchResults = await Opportunity.find({
          $or: [
            { title: { $regex: keywordQuery, $options: 'i' } },
            { description: { $regex: keywordQuery, $options: 'i' } },
            { domain: { $regex: keywordQuery, $options: 'i' } },
            { 'requirements': { $in: filters.keywords.map(k => new RegExp(k, 'i')) } }
          ]
        })
        .limit(limit)
        .sort({ createdAt: -1 })
        .lean();
        
        if (textSearchResults.length > 0) {
          console.log(`Text search found ${textSearchResults.length} results for keywords: ${filters.keywords.join(', ')}`);
          // Merge text search results with semantic results
          semanticResults.push(...textSearchResults);
        }
      } catch (e) {
        console.error('Text-based search failed:', e.message);
      }
    }

    // Combine and deduplicate results
    const resultMap = new Map();
    
    // Add semantic results first (they're more relevant)
    semanticResults.forEach(opp => {
      if (opp._id) {
        resultMap.set(opp._id.toString(), { ...opp, source: 'semantic' });
      }
    });

    // Add filtered results (if any)
    filteredResults.opportunities.forEach(opp => {
      if (opp._id) {
        const id = opp._id.toString();
        if (!resultMap.has(id)) {
          resultMap.set(id, { ...opp, source: 'filtered' });
        }
      }
    });

    // Convert to array
    let combinedResults = Array.from(resultMap.values());
    
    // If we have fewer results than requested, supplement with SERP API live search
    if (combinedResults.length < limit && discoveryService.enabled) {
      try {
        console.log(`Only ${combinedResults.length} local results found, supplementing with SERP API search...`);
        const serpResults = await discoveryService.searchOpportunities(query, limit - combinedResults.length);
        
        // Add SERP results to combined results (mark them clearly)
        if (serpResults.length > 0) {
          console.log(`Added ${serpResults.length} live results from SERP API`);
          combinedResults = [...combinedResults, ...serpResults];
        }
      } catch (serpError) {
        console.error('SERP API search failed:', serpError.message);
        // Continue without SERP results
      }
    }
    
    // If no local results but SERP API is enabled, try SERP API as primary source
    if (combinedResults.length === 0 && discoveryService.enabled) {
      try {
        console.log('No local results found, using SERP API as primary source...');
        const serpResults = await discoveryService.searchOpportunities(query, limit);
        if (serpResults.length > 0) {
          combinedResults = serpResults;
          console.log(`Found ${serpResults.length} live results from SERP API`);
        }
      } catch (serpError) {
        console.error('SERP API search failed:', serpError.message);
      }
    }
    
    // Limit final results
    const finalResults = combinedResults.slice(0, limit);

    if (canSendResponse(req, res)) {
      res.json({
        opportunities: finalResults,
        total: finalResults.length,
        searchMethod: semanticResults.length > 0 ? 'semantic' : 
                     finalResults.some(r => r.isSerpResult) ? 'serp-api' : 'filtered',
        hasLiveResults: finalResults.some(r => r.isSerpResult)
      });
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'SEARCH_FAILED', message: 'Search failed', details: error.message, requestId: req.id } });
    }
  }
});

// Semantic search
router.post('/semantic-search', async (req, res) => {
  try {
    const { error, value } = searchSchema.validate(req.body);
    if (error) {
      if (canSendResponse(req, res)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
      }
      return;
    }
    const { query, limit = 10 } = value;

    const results = await searchByEmbedding(query, limit);
    if (canSendResponse(req, res)) {
      res.json({ opportunities: results });
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'SEMANTIC_SEARCH_FAILED', message: 'Semantic search failed', details: error.message, requestId: req.id } });
    }
  }
});

// Get personalized AI recommendations (requires authentication)
// NOTE: This must be defined BEFORE /:id route to avoid "recommendations" being treated as an ID
router.get('/recommendations', authenticateToken, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const recommendations = await getPersonalizedRecommendations(req.user.userId, limit);
    
    // Ensure recommendations is always an array
    const safeRecommendations = Array.isArray(recommendations) ? recommendations : [];
    
    if (canSendResponse(req, res)) {
      res.json({
        recommendations: safeRecommendations,
        count: safeRecommendations.length,
        message: 'AI-powered personalized recommendations'
      });
    }
  } catch (error) {
    console.error('Error in recommendations endpoint:', error);
    if (canSendResponse(req, res)) {
      // If it's a user-related error, provide more context
      let errorMessage = 'Failed to get personalized recommendations';
      if (error.message && error.message.includes('User not found')) {
        errorMessage = 'User profile not found. Please ensure you are logged in.';
      } else if (error.message) {
        errorMessage = `Failed to get personalized recommendations: ${error.message}`;
      }
      
      res.status(500).json({ 
        error: { 
          code: 'RECOMMENDATIONS_FAILED', 
          message: errorMessage, 
          details: error.message, 
          requestId: req.id 
        } 
      });
    }
  }
});

// Get single opportunity
router.get('/:id', async (req, res) => {
  try {
    const opportunity = await getOpportunityById(req.params.id);
    if (!opportunity) {
      if (canSendResponse(req, res)) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Opportunity not found', details: null, requestId: req.id } });
      }
      return;
    }
    if (canSendResponse(req, res)) {
      res.json(opportunity);
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'OPPORTUNITY_FETCH_FAILED', message: 'Failed to fetch opportunity', details: error.message, requestId: req.id } });
    }
  }
});

// Create opportunity (admin only - for MVP)
router.post('/', async (req, res) => {
  try {
    const { error, value } = opportunitySchema.validate(req.body);
    if (error) {
      if (canSendResponse(req, res)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
      }
      return;
    }
    const opportunity = await createOpportunity(value);
    if (canSendResponse(req, res)) {
      res.status(201).json(opportunity);
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'OPPORTUNITY_CREATE_FAILED', message: 'Failed to create opportunity', details: error.message, requestId: req.id } });
    }
  }
});

// Update opportunity
router.put('/:id', async (req, res) => {
  try {
    const { error, value } = opportunitySchema.min(1).validate(req.body);
    if (error) {
      if (canSendResponse(req, res)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: error.details[0].message, details: null, requestId: req.id } });
      }
      return;
    }
    const opportunity = await updateOpportunity(req.params.id, value);
    if (canSendResponse(req, res)) {
      res.json(opportunity);
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'OPPORTUNITY_UPDATE_FAILED', message: 'Failed to update opportunity', details: error.message, requestId: req.id } });
    }
  }
});

// Delete opportunity
router.delete('/:id', async (req, res) => {
  try {
    await deleteOpportunity(req.params.id);
    if (canSendResponse(req, res)) {
      res.json({ message: 'Opportunity deleted' });
    }
  } catch (error) {
    if (canSendResponse(req, res)) {
      res.status(500).json({ error: { code: 'OPPORTUNITY_DELETE_FAILED', message: 'Failed to delete opportunity', details: error.message, requestId: req.id } });
    }
  }
});

export default router;