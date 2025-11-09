import Opportunity from '../models/Opportunity.js';
import { generateEmbedding, generateSummary, analyzeOpportunityRelevance } from '../config/openai.js';
import User from '../models/User.js';

export async function createOpportunity(data) {
  try {
    // Generate embedding for semantic search
    const embeddingText = `${data.title} ${data.domain} ${data.description}`.substring(0, 8191);
    const embedding = await generateEmbedding(embeddingText);

    // Generate summary if description is long
    let summary = data.summary;
    if (!summary && data.description.length > 200) {
      summary = await generateSummary(data.description);
    }

    const opportunity = new Opportunity({
      ...data,
      embedding,
      summary,
    });

    await opportunity.save();
    return opportunity;
  } catch (error) {
    console.error('Error creating opportunity:', error);
    throw error;
  }
}

export async function getAllOpportunities(filters = {}, limit = 50, skip = 0) {
  try {
    const query = {};
    const otherFilters = {};

    // Build structured filters (type, domain, location, remote)
    if (filters.type) otherFilters.type = filters.type;
    if (filters.domain) otherFilters.domain = filters.domain;
    if (filters.location) otherFilters.location = new RegExp(filters.location, 'i');
    if (filters.remote !== undefined) otherFilters.remote = filters.remote;

    // If we have keywords, search in title, description, domain, and requirements
    if (filters.keywords && Array.isArray(filters.keywords) && filters.keywords.length > 0) {
      const keywordRegex = filters.keywords.map(k => new RegExp(k, 'i'));
      const keywordQuery = {
        $or: [
          { title: { $regex: filters.keywords.join('|'), $options: 'i' } },
          { description: { $regex: filters.keywords.join('|'), $options: 'i' } },
          { domain: { $regex: filters.keywords.join('|'), $options: 'i' } },
          { requirements: { $in: keywordRegex } }
        ]
      };
      
      // If we have other filters, combine with AND
      if (Object.keys(otherFilters).length > 0) {
        query.$and = [
          otherFilters,
          keywordQuery
        ];
      } else {
        // Just use keyword query if no other filters
        Object.assign(query, keywordQuery);
      }
    } else {
      // No keywords, just use other filters
      Object.assign(query, otherFilters);
    }

    // Use parallel execution for better performance
    const [opportunities, total] = await Promise.all([
      Opportunity.find(query)
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip)
        .lean(),
      Opportunity.countDocuments(query)
    ]);

    return { opportunities, total };
  } catch (error) {
    console.error('Error fetching opportunities:', error);
    throw error;
  }
}

export async function searchByEmbedding(queryText, limit = 10) {
  try {
    // Generate embedding for the query
    const queryEmbedding = await generateEmbedding(queryText);

    // Get a larger pool of opportunities for better results
    // We'll do similarity search in memory for now
    const opportunities = await Opportunity.find()
      .select('+embedding')
      .limit(500) // Increase pool size for better matches
      .sort({ createdAt: -1 }) // Prefer recent opportunities
      .lean();

    // Filter out opportunities without embeddings
    const opportunitiesWithEmbeddings = opportunities.filter(opp => 
      opp.embedding && 
      Array.isArray(opp.embedding) && 
      opp.embedding.length > 0 &&
      opp.embedding.length === queryEmbedding.length
    );

    if (opportunitiesWithEmbeddings.length === 0) {
      console.warn('No opportunities with embeddings found');
      return [];
    }

    // Calculate cosine similarity
    const results = opportunitiesWithEmbeddings
      .map((opp) => {
        try {
          const similarity = cosineSimilarity(queryEmbedding, opp.embedding);
          return { ...opp, similarity };
        } catch (err) {
          console.error('Error calculating similarity:', err.message);
          return null;
        }
      })
      .filter(opp => opp !== null && opp.similarity > 0.2) // Minimum similarity threshold
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);

    return results;
  } catch (error) {
    console.error('Error searching by embedding:', error);
    throw error;
  }
}

export async function getOpportunityById(id) {
  try {
    return await Opportunity.findById(id).lean();
  } catch (error) {
    console.error('Error fetching opportunity:', error);
    throw error;
  }
}

export async function updateOpportunity(id, data) {
  try {
    return await Opportunity.findByIdAndUpdate(id, data, { new: true }).lean();
  } catch (error) {
    console.error('Error updating opportunity:', error);
    throw error;
  }
}

export async function deleteOpportunity(id) {
  try {
    return await Opportunity.findByIdAndDelete(id);
  } catch (error) {
    console.error('Error deleting opportunity:', error);
    throw error;
  }
}

/**
 * Get personalized recommendations for a user based on their profile
 * Uses AI embeddings to match user preferences with opportunities
 */
export async function getPersonalizedRecommendations(userId, limit = 20) {
  try {
    const user = await User.findById(userId).lean();
    if (!user) {
      throw new Error('User not found');
    }

    // Build user profile embedding text from preferences and skills
    const userProfileText = buildUserProfileText(user);
    
    // If user has minimal profile, return trending opportunities instead
    if (!userProfileText || userProfileText.trim().length < 10) {
      console.log('User has minimal profile, returning trending opportunities');
      return await getTrendingOpportunities(limit);
    }

    // Generate embedding for user profile
    let userEmbedding;
    try {
      userEmbedding = await generateEmbedding(userProfileText);
      if (!userEmbedding || !Array.isArray(userEmbedding) || userEmbedding.length === 0) {
        throw new Error('Invalid embedding generated');
      }
    } catch (embeddingError) {
      console.error('Failed to generate user embedding:', embeddingError.message);
      // If embedding generation fails (e.g., API key missing or API error), fall back to trending
      return await getTrendingOpportunities(limit);
    }

    // Build query based on user preferences
    const query = buildPreferenceQuery(user.profile);

    // Fetch opportunities matching preferences (reduced set for faster processing)
    const candidates = await Opportunity.find(query)
      .select('+embedding')
      .limit(500) // Reasonable limit for processing
      .lean();

    if (candidates.length === 0) {
      return await getTrendingOpportunities(limit);
    }

    // Filter out opportunities without embeddings and calculate similarity scores
    const candidatesWithEmbeddings = candidates.filter(opp => 
      opp.embedding && 
      Array.isArray(opp.embedding) && 
      opp.embedding.length > 0 &&
      opp.embedding.length === userEmbedding.length
    );

    // If no candidates have embeddings, return trending opportunities
    if (candidatesWithEmbeddings.length === 0) {
      console.log('No opportunities with embeddings found, returning trending opportunities');
      return await getTrendingOpportunities(limit);
    }

    // Step 1: Calculate embedding similarity and preference scores for all candidates
    const initialScored = candidatesWithEmbeddings
      .map((opp) => {
        try {
          const similarity = cosineSimilarity(userEmbedding, opp.embedding);
          const preferenceScore = calculatePreferenceScore(user.profile, opp);
          
          // Initial score based on embedding and preferences
          const initialScore = (similarity * 0.6) + (preferenceScore * 0.4);
          
          return { 
            ...opp, 
            similarity,
            preferenceScore,
            aiRelevanceScore: 0.5, // Default, will be updated if analyzed
            initialScore,
            score: initialScore
          };
        } catch (err) {
          console.error('Error calculating similarity for opportunity:', opp._id, err.message);
          return null;
        }
      })
      .filter(opp => opp !== null && opp.similarity > 0.25) // Minimum threshold
      .sort((a, b) => b.initialScore - a.initialScore); // Sort by initial score

    // Step 2: Use Gemini to analyze top candidates (limit to top 30 to control API calls)
    const topCandidates = initialScored.slice(0, Math.min(30, initialScored.length));
    const aiAnalyzedCandidates = await Promise.all(
      topCandidates.map(async (opp) => {
        try {
          // Analyze with Gemini for semantic understanding
          const analysis = await analyzeOpportunityRelevance(opp, userProfileText);
          opp.aiRelevanceScore = analysis.relevanceScore;
          opp.aiAnalysis = {
            matchReason: analysis.matchReason,
            matchedSkills: analysis.matchedSkills,
            relevanceLevel: analysis.relevanceLevel
          };
          
          // Recalculate score with AI analysis: 35% embedding, 35% AI relevance, 30% preference
          opp.score = (opp.similarity * 0.35) + (analysis.relevanceScore * 0.35) + (opp.preferenceScore * 0.3);
          
          return opp;
        } catch (aiError) {
          console.error('AI analysis failed for opportunity:', opp._id, aiError.message);
          // Keep original score if AI fails
          return opp;
        }
      })
    );

    // Step 3: Combine AI-analyzed candidates with remaining candidates
    const remainingCandidates = initialScored.slice(30).map(opp => {
      // For non-analyzed candidates, use slightly lower weight for embedding
      opp.score = (opp.similarity * 0.5) + (opp.preferenceScore * 0.5);
      return opp;
    });

    // Step 4: Merge and sort by final score
    const allScored = [...aiAnalyzedCandidates, ...remainingCandidates]
      .filter(opp => {
        // Filter: must have decent embedding similarity OR good AI relevance OR good preference match
        return opp.similarity > 0.3 || opp.aiRelevanceScore > 0.5 || opp.preferenceScore > 0.6;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    // If we don't have enough high-quality matches, supplement with trending
    // But only if we have very few good matches (less than 5)
    if (allScored.length < 5) {
      console.log(`Only ${allScored.length} good matches found, supplementing with trending`);
      const trending = await getTrendingOpportunities(Math.max(limit - allScored.length, 5));
      // Don't add trending if we have some good matches - return what we have
      if (allScored.length > 0) {
        return allScored; // Return what we have rather than diluting with unrelated results
      }
      return trending;
    }

    return allScored;
  } catch (error) {
    console.error('Error getting personalized recommendations:', error);
    // Fallback to trending if anything fails
    try {
      return await getTrendingOpportunities(limit);
    } catch (fallbackError) {
      console.error('Error getting trending opportunities as fallback:', fallbackError);
      // Last resort: return empty array
      return [];
    }
  }
}

/**
 * Build user profile text for embedding generation
 * Creates a comprehensive profile text that includes all user interests semantically
 */
function buildUserProfileText(user) {
  const parts = [];
  
  // Start with career goals/bio (most important for semantic matching)
  if (user.profile && user.profile.bio) {
    parts.push(user.profile.bio);
  }
  
  // Add skills with context
  if (user.profile && user.profile.skills && user.profile.skills.length > 0) {
    parts.push(`Technical skills and expertise: ${user.profile.skills.join(', ')}`);
  }
  
  // Add domains/interests with better context
  if (user.profile && user.profile.preferredDomains && user.profile.preferredDomains.length > 0) {
    // Map domain slugs to more descriptive text
    const domainMap = {
      'software-engineering': 'software engineering, software development, programming',
      'data-science': 'data science, data analysis, analytics, statistics',
      'machine-learning': 'machine learning, artificial intelligence, AI, deep learning, neural networks',
      'product': 'product management, product design, product development',
      'design': 'design, UI/UX, user experience, user interface',
      'marketing': 'marketing, digital marketing, growth marketing',
      'sales': 'sales, business development, account management',
      'finance': 'finance, financial analysis, accounting, fintech',
      'other': 'various fields and interests'
    };
    
    const domainDescriptions = user.profile.preferredDomains.map(domain => 
      domainMap[domain] || domain
    ).join(', ');
    parts.push(`Interested in working in: ${domainDescriptions}`);
  }
  
  // Add preferred types
  if (user.profile && user.profile.preferredTypes && user.profile.preferredTypes.length > 0) {
    parts.push(`Looking for: ${user.profile.preferredTypes.join(', ')} opportunities`);
  }
  
  // Add location preferences
  if (user.profile && user.profile.preferredLocations && user.profile.preferredLocations.length > 0) {
    parts.push(`Preferred locations: ${user.profile.preferredLocations.join(', ')}`);
  }
  
  if (user.profile && user.profile.remoteOnly) {
    parts.push('Prefer remote work opportunities');
  }
  
  // Combine into a rich profile text
  return parts.join('. ');
}

/**
 * Build MongoDB query from user preferences
 */
function buildPreferenceQuery(profile) {
  const query = {};
  
  if (profile && profile.preferredTypes && profile.preferredTypes.length > 0) {
    query.type = { $in: profile.preferredTypes };
  }
  
  if (profile && profile.preferredDomains && profile.preferredDomains.length > 0) {
    query.domain = { $in: profile.preferredDomains };
  }
  
  if (profile && profile.remoteOnly) {
    query.remote = true;
  }
  
  if (profile && profile.preferredLocations && profile.preferredLocations.length > 0) {
    // Match any of the preferred locations
    query.$or = [
      { location: { $regex: profile.preferredLocations.join('|'), $options: 'i' } },
      { remote: true }
    ];
  }
  
  return query;
}

/**
 * Calculate preference score based on user profile and opportunity match
 */
function calculatePreferenceScore(profile, opportunity) {
  let score = 0.5; // Base score
  
  if (!profile) return score;
  
  // Type match bonus
  if (profile.preferredTypes && profile.preferredTypes.includes(opportunity.type)) {
    score += 0.2;
  }
  
  // Domain match bonus
  if (profile.preferredDomains && profile.preferredDomains.includes(opportunity.domain)) {
    score += 0.2;
  }
  
  // Remote preference match
  if (profile.remoteOnly && opportunity.remote) {
    score += 0.1;
  }
  
  // Location match
  if (profile.preferredLocations && profile.preferredLocations.length > 0) {
    const locationMatch = profile.preferredLocations.some(loc => 
      opportunity.location?.toLowerCase().includes(loc.toLowerCase())
    );
    if (locationMatch || opportunity.remote) {
      score += 0.1;
    }
  }
  
  return Math.min(score, 1.0);
}

/**
 * Get trending opportunities (most recent, popular ones)
 */
async function getTrendingOpportunities(limit) {
  try {
    return await Opportunity.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error('Error getting trending opportunities:', error);
    return [];
  }
}

// Cosine similarity calculation
function cosineSimilarity(vecA, vecB) {
  try {
    if (!vecA || !vecB) return 0;
    if (!Array.isArray(vecA) || !Array.isArray(vecB)) return 0;
    if (vecA.length === 0 || vecB.length === 0) return 0;
    if (vecA.length !== vecB.length) return 0;

    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;

    for (let i = 0; i < vecA.length; i++) {
      const valA = typeof vecA[i] === 'number' ? vecA[i] : 0;
      const valB = typeof vecB[i] === 'number' ? vecB[i] : 0;
      
      dotProduct += valA * valB;
      magnitudeA += valA * valA;
      magnitudeB += valB * valB;
    }

    magnitudeA = Math.sqrt(magnitudeA);
    magnitudeB = Math.sqrt(magnitudeB);

    if (magnitudeA === 0 || magnitudeB === 0) return 0;
    if (isNaN(dotProduct) || isNaN(magnitudeA) || isNaN(magnitudeB)) return 0;

    const similarity = dotProduct / (magnitudeA * magnitudeB);
    return isNaN(similarity) ? 0 : similarity;
  } catch (error) {
    console.error('Error calculating cosine similarity:', error.message);
    return 0;
  }
}