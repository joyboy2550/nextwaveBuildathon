import { GoogleGenAI } from '@google/genai';
import axios from 'axios';

let ai = null;

function getGeminiClient() {
  if (!ai) {
    // The client gets the API key from the environment variable `GEMINI_API_KEY`
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }
    // Initialize Gemini client with API key
    // Note: @google/genai may require the API key to be passed during initialization
    // If the SDK doesn't read from env automatically, we'll use axios directly
    try {
      ai = new GoogleGenAI(process.env.GEMINI_API_KEY);
    } catch (e) {
      // If constructor doesn't accept key, try without it (might read from env)
      ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
  }
  return ai;
}

/**
 * Generate embedding using Google's embedding API
 * Using REST API directly for embeddings
 */
export async function generateEmbedding(text) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Invalid text provided for embedding');
    }

    // Use text-embedding-004 model for embeddings
    const response = await axios.post(
      'https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent',
      {
        model: 'models/text-embedding-004',
        content: {
          parts: [{ text: text }],
        },
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
        params: {
          key: apiKey,
        },
      }
    );

    // Handle different possible response structures
    if (!response.data) {
      throw new Error('Empty response from embedding API');
    }

    let embedding;
    if (response.data.embedding) {
      embedding = response.data.embedding.values || response.data.embedding;
    } else if (Array.isArray(response.data)) {
      embedding = response.data;
    } else {
      throw new Error('Unexpected response structure from embedding API');
    }

    if (!Array.isArray(embedding) || embedding.length === 0) {
      throw new Error('Invalid embedding format received');
    }

    return embedding;
  } catch (error) {
    if (error.response) {
      // API returned an error response
      console.error('Embedding API error:', error.response.status, error.response.data);
      throw new Error(`Embedding API error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
    } else if (error.request) {
      // Request made but no response
      console.error('No response from embedding API:', error.message);
      throw new Error('Failed to connect to embedding API');
    } else {
      // Error setting up request
      console.error('Error generating embedding:', error.message);
      throw error;
    }
  }
}

/**
 * Batch generate embeddings for multiple texts
 * Reduces API calls and costs by processing in batches
 */
export async function generateBatchEmbeddings(texts) {
  try {
    if (!texts || texts.length === 0) return [];
    if (texts.length === 1) {
      const embedding = await generateEmbedding(texts[0]);
      return [embedding];
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    const BATCH_SIZE = 100; // Conservative batch size for Gemini API
    const embeddings = [];

    // Process in batches
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      
      // For batch embeddings, we need to call the API multiple times
      // as Gemini doesn't support true batch embeddings like OpenAI
      // So we'll process them individually but with Promise.all for parallelization
      const batchPromises = batch.map(text => generateEmbedding(text));
      const batchEmbeddings = await Promise.all(batchPromises);
      
      embeddings.push(...batchEmbeddings);
      
      // Rate limiting: small delay between batches
      if (i + BATCH_SIZE < texts.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    return embeddings;
  } catch (error) {
    console.error('Error generating batch embeddings:', error.message);
    throw error;
  }
}

export async function generateSummary(text) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [{
          parts: [{
            text: `You are a helpful assistant that creates concise 1-2 sentence summaries of job and opportunity listings.

Summarize this opportunity in 1-2 sentences:

${text}`
          }]
        }]
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.data || !response.data.candidates || !response.data.candidates[0]) {
      throw new Error('Invalid response from Gemini API');
    }

    return response.data.candidates[0].content.parts[0].text;
  } catch (error) {
    console.error('Error generating summary:', error.message);
    throw error;
  }
}

export async function parseNaturalLanguageQuery(query) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [{
          parts: [{
            text: `You are a helpful assistant that parses natural language queries about job opportunities, internships, and hackathons. 
Extract filters and return a JSON object with the following structure:
- type: "job", "internship", or "hackathon" (if mentioned)
- location: city, country, or region name (if mentioned)
- domain: one of: "software-engineering", "data-science", "machine-learning", "product", "design", "marketing", "sales", "finance", "other" (map from query text, use "other" if domain is unclear or specialized like "quantum", "blockchain", etc.)
- remote: boolean (true if user mentions remote/work from home)
- keywords: array of ALL important terms from the query (technologies, skills, fields, etc.) - be comprehensive and include specialized terms

Examples:
Query: "python AI internships in Europe" -> { "type": "internship", "location": "Europe", "domain": "machine-learning", "remote": false, "keywords": ["python", "AI", "artificial intelligence", "machine learning"] }
Query: "remote software engineer jobs" -> { "type": "job", "remote": true, "domain": "software-engineering", "keywords": ["software engineer", "software development"] }
Query: "quantum internships" -> { "type": "internship", "domain": "other", "keywords": ["quantum", "quantum computing", "quantum physics", "quantum engineering"] }
Query: "blockchain developer" -> { "type": "job", "domain": "other", "keywords": ["blockchain", "blockchain developer", "cryptocurrency", "web3"] }

IMPORTANT: Always include comprehensive keywords - include the main term plus related terms and synonyms. For specialized fields (quantum, blockchain, etc.), use domain: "other" but include detailed keywords.

Return ONLY valid JSON, no other text.

Query: ${query}`
          }]
        }]
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.data || !response.data.candidates || !response.data.candidates[0]) {
      throw new Error('Invalid response from Gemini API');
    }

    const content = response.data.candidates[0].content.parts[0].text;
    // Clean up the response in case there's markdown formatting
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonString = jsonMatch ? jsonMatch[0] : content;
    const parsed = JSON.parse(jsonString);
    
    // Ensure keywords array exists
    if (!parsed.keywords || !Array.isArray(parsed.keywords)) {
      parsed.keywords = [query];
    }
    
    return parsed;
  } catch (error) {
    console.error('Error parsing query:', error.message);
    return { keywords: [query] };
  }
}

/**
 * Use Gemini to analyze opportunity relevance to user interests
 * This provides semantic understanding beyond just embeddings
 */
export async function analyzeOpportunityRelevance(opportunity, userProfileText) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    const opportunityText = `${opportunity.title || ''} ${opportunity.description || ''} ${opportunity.requirements?.join(' ') || ''}`.substring(0, 3000);
    
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [{
          parts: [{
            text: `You are an AI assistant that analyzes job opportunities and matches them to user interests.

User Profile/Interests:
${userProfileText}

Opportunity:
Title: ${opportunity.title || 'N/A'}
Description: ${opportunityText.substring(0, 2000)}
Domain: ${opportunity.domain || 'N/A'}
Type: ${opportunity.type || 'N/A'}
Location: ${opportunity.location || 'N/A'}

Analyze how well this opportunity matches the user's interests. Consider:
- Technical skills match (e.g., if user knows Python and AI, match Python AI roles)
- Domain alignment (e.g., if user likes machine-learning, match AI/ML roles)
- Career goals alignment
- Overall relevance

Return a JSON object with:
- relevanceScore: number from 0-1 (1 = perfect match, 0 = no match)
- matchReason: short explanation of why it matches (or doesn't match)
- matchedSkills: array of skills/interests that match
- relevanceLevel: "high", "medium", or "low"

Return ONLY valid JSON, no markdown or extra text.

JSON:`
          }]
        }]
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.data || !response.data.candidates || !response.data.candidates[0]) {
      throw new Error('Invalid response from Gemini API');
    }

    const content = response.data.candidates[0].content.parts[0].text;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonString = jsonMatch ? jsonMatch[0] : content;
    const analysis = JSON.parse(jsonString);
    
    // Validate and set defaults
    return {
      relevanceScore: Math.min(1, Math.max(0, parseFloat(analysis.relevanceScore) || 0)),
      matchReason: analysis.matchReason || 'No analysis available',
      matchedSkills: Array.isArray(analysis.matchedSkills) ? analysis.matchedSkills : [],
      relevanceLevel: analysis.relevanceLevel || 'low'
    };
  } catch (error) {
    console.error('Error analyzing opportunity relevance:', error.message);
    // Return default low relevance if analysis fails
    return {
      relevanceScore: 0.3,
      matchReason: 'Unable to analyze',
      matchedSkills: [],
      relevanceLevel: 'low'
    };
  }
}

/**
 * Chat with Gemini AI assistant
 * This provides a conversational AI interface for users to ask questions
 */
export async function chatWithGemini(message, conversationHistory = [], user = null) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    // Build context about the user if available
    let userContext = '';
    if (user && user.profile) {
      const skills = user.profile.skills?.join(', ') || 'Not specified';
      const domains = user.profile.preferredDomains?.join(', ') || 'Not specified';
      const types = user.profile.preferredTypes?.join(', ') || 'Not specified';
      const locations = user.profile.preferredLocations?.join(', ') || 'Not specified';
      const careerGoals = user.profile.bio || 'Not specified';

      userContext = `
User Profile Context:
- Skills: ${skills}
- Preferred Domains: ${domains}
- Preferred Opportunity Types: ${types}
- Preferred Locations: ${locations}
- Career Goals: ${careerGoals}

`;
    }

    // Build conversation history for context
    const historyText = conversationHistory.length > 0
      ? conversationHistory.map((msg, idx) => {
          if (msg.role === 'user') {
            return `User: ${msg.content}`;
          } else {
            return `Assistant: ${msg.content}`;
          }
        }).join('\n')
      : '';

    // System prompt for the AI assistant
    const systemPrompt = `You are a helpful AI assistant for OpportuneAI, a platform that helps users discover job opportunities, internships, and hackathons. 

${userContext}

Your role is to:
1. Help users find opportunities that match their interests
2. Answer questions about job searching, career development, and opportunities
3. Provide advice on skills, domains, and opportunity types
4. Help users refine their search queries and preferences
5. Explain features of the platform

Be friendly, concise, and helpful. If the user asks about opportunities, guide them to search or use filters. If they ask about their profile, remind them they can update it in the profile page.

Current conversation history:
${historyText}

User's new message:`;

    // Build the full prompt
    const fullPrompt = `${systemPrompt}\n${message}\n\nAssistant:`;

    // Call Gemini API
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [{
          parts: [{
            text: fullPrompt
          }]
        }],
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 1024,
        },
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.data || !response.data.candidates || !response.data.candidates[0]) {
      throw new Error('Invalid response from Gemini API');
    }

    const content = response.data.candidates[0].content.parts[0].text;

    return {
      text: content.trim(),
      model: 'gemini-2.5-flash',
    };
  } catch (error) {
    console.error('Error chatting with Gemini:', error.message);
    throw error;
  }
}

export default getGeminiClient;
