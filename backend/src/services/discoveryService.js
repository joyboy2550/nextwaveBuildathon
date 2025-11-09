/**
 * SerpApi Discovery Service
 * 
 * Discovers new opportunity URLs using SerpApi (Google Search Results API)
 * and queues them for scraping.
 * 
 * Uses direct HTTP requests to SerpApi REST API:
 * https://serpapi.com/search.json?q=query&api_key=key
 */

import axios from 'axios';
import SerpResult from '../models/SerpResult.js';
import Opportunity from '../models/Opportunity.js';

export class DiscoveryService {
  constructor() {
    const apiKey = process.env.SERPAPI_API_KEY;
    if (!apiKey) {
      console.warn('⚠️  SERPAPI_API_KEY not configured. Discovery service will be disabled.');
      this.enabled = false;
      this.apiKey = null;
      this.baseUrl = 'https://serpapi.com/search.json';
    } else {
      this.enabled = true;
      this.apiKey = apiKey;
      this.baseUrl = 'https://serpapi.com/search.json';
    }

    // Predefined search queries for discovery
    this.discoveryQueries = [
      // Devpost queries
      { query: 'site:devpost.com hackathon 2025', source: 'devpost', type: 'hackathon' },
      { query: 'site:devpost.com hackathon 2024', source: 'devpost', type: 'hackathon' },
      { query: 'site:devpost.com competition', source: 'devpost', type: 'hackathon' },
      
      // Internshala queries
      { query: 'site:internshala.com AI internships', source: 'internshala', type: 'internship' },
      { query: 'site:internshala.com software engineering internships', source: 'internshala', type: 'internship' },
      { query: 'site:internshala.com data science internships', source: 'internshala', type: 'internship' },
      { query: 'site:internshala.com remote internships', source: 'internshala', type: 'internship' },
      
      // LinkedIn job queries
      { query: 'site:linkedin.com/jobs AI engineer remote', source: 'linkedin', type: 'job' },
      { query: 'site:linkedin.com/jobs software developer', source: 'linkedin', type: 'job' },
      { query: 'site:linkedin.com/jobs data scientist', source: 'linkedin', type: 'job' },
      { query: 'site:linkedin.com/jobs machine learning', source: 'linkedin', type: 'job' },
      
      // RemoteOK queries
      { query: 'site:remoteok.com remote jobs', source: 'remoteok', type: 'job' },
      { query: 'site:remoteok.com software engineer', source: 'remoteok', type: 'job' },
      
      // Unstop queries
      { query: 'site:unstop.com hackathons', source: 'unstop', type: 'hackathon' },
      { query: 'site:unstop.com competitions', source: 'unstop', type: 'hackathon' },
      { query: 'site:unstop.com internships', source: 'unstop', type: 'internship' },
      
      // Generic opportunity queries
      { query: 'remote AI internships 2025', source: 'generic', type: 'internship' },
      { query: 'software engineering jobs remote', source: 'generic', type: 'job' },
      { query: 'data science hackathons 2025', source: 'generic', type: 'hackathon' },
    ];
  }

  /**
   * Search for opportunities using SerpApi (for live search results)
   * Returns opportunities in a format compatible with the Opportunity model
   */
  async searchOpportunities(searchQuery, limit = 20) {
    if (!this.enabled) {
      console.log(`  ⚠️  SerpApi search skipped (SerpApi not configured) for: ${searchQuery}`);
      return [];
    }

    try {
      console.log(`  🔍 Searching SerpApi for: "${searchQuery}"`);

      // Build search query - add "internship" or "job" keywords if needed
      let query = searchQuery;
      
      // Enhance query for better results
      if (!query.toLowerCase().includes('internship') && 
          !query.toLowerCase().includes('job') && 
          !query.toLowerCase().includes('opportunity')) {
        query = `${searchQuery} internship OR job opportunity`;
      }

      // SerpApi REST API request for Google Jobs or regular Google search
      const params = {
        q: query,
        num: Math.min(limit, 50), // Limit results
        engine: 'google',
        safe: 'active',
        api_key: this.apiKey,
        hl: 'en', // Language
        gl: 'us', // Country
      };

      // Execute HTTP request to SerpApi
      const response = await axios.get(this.baseUrl, { params, timeout: 30000 });
      const searchResults = response.data;

      // Check for errors in response
      if (searchResults.error) {
        console.error('SerpApi error:', searchResults.error);
        return [];
      }

      // Extract organic results
      const organicResults = searchResults.organic_results || [];
      
      // Extract Google Jobs results if available (multiple formats)
      let jobsResults = [];
      if (searchResults.jobs_results) {
        if (Array.isArray(searchResults.jobs_results)) {
          jobsResults = searchResults.jobs_results;
        } else if (Array.isArray(searchResults.jobs_results.jobs)) {
          jobsResults = searchResults.jobs_results.jobs;
        }
      }
      
      // Also check for other job-related result formats
      const peopleAlsoAsk = searchResults.people_also_ask || [];
      const relatedQuestions = searchResults.related_questions || [];
      
      // Combine organic results and job results
      const allResults = [...organicResults, ...jobsResults];
      
      console.log(`    ✓ Found ${allResults.length} results from SerpApi`);

      // Convert SERP results to opportunity-like format
      const opportunities = allResults
        .filter(result => {
          const url = result.link || result.url || result.apply_link;
          return url && url.startsWith('http');
        })
        .slice(0, limit)
        .map((result, index) => {
          // Handle different SERP result formats
          const url = result.link || result.url || result.apply_link || result.website || '';
          const title = result.title || result.name || 'Untitled Opportunity';
          const snippet = result.snippet || result.description || result.summary || '';
          const company = result.company_name || result.company || result.employer || '';
          const location = result.location || result.detected_extensions?.location || 
                          result.place?.city || result.place?.country || '';
          
          // Infer opportunity type from query/result
          let oppType = 'job'; // Default
          const titleLower = title.toLowerCase();
          const snippetLower = snippet.toLowerCase();
          const queryLower = searchQuery.toLowerCase();
          
          if (queryLower.includes('internship') || titleLower.includes('internship') || snippetLower.includes('internship')) {
            oppType = 'internship';
          } else if (queryLower.includes('hackathon') || titleLower.includes('hackathon') || snippetLower.includes('hackathon')) {
            oppType = 'hackathon';
          }
          
          // Infer domain from title and description
          let domain = 'other';
          const text = `${title} ${snippet}`.toLowerCase();
          if (text.includes('software') || text.includes('developer') || text.includes('engineer') || 
              text.includes('programming') || text.includes('full stack') || text.includes('backend') || 
              text.includes('frontend')) {
            domain = 'software-engineering';
          } else if (text.includes('data science') || text.includes('data scientist') || 
                     text.includes('data analyst') || text.includes('business analyst')) {
            domain = 'data-science';
          } else if (text.includes('machine learning') || text.includes('ai') || 
                     text.includes('artificial intelligence') || text.includes('ml engineer') ||
                     text.includes('deep learning') || text.includes('neural network')) {
            domain = 'machine-learning';
          } else if (text.includes('product manager') || text.includes('product management') ||
                     text.includes('pm ') || text.includes('product owner')) {
            domain = 'product';
          } else if (text.includes('designer') || text.includes('ui ') || text.includes('ux ') ||
                     text.includes('user experience') || text.includes('user interface')) {
            domain = 'design';
          } else if (text.includes('marketing') || text.includes('growth') || text.includes('seo')) {
            domain = 'marketing';
          } else if (text.includes('sales') || text.includes('business development')) {
            domain = 'sales';
          } else if (text.includes('finance') || text.includes('accounting') || text.includes('analyst')) {
            domain = 'finance';
          }
          
          // Check if remote - check multiple fields
          const locationText = location.toLowerCase();
          const isRemote = text.includes('remote') || text.includes('work from home') || 
                          text.includes('wfh') || text.includes('virtual') ||
                          locationText.includes('remote') || result.remote === true ||
                          result.work_type === 'remote';
          
          // Extract salary if available
          const salary = result.salary || result.detected_extensions?.salary || '';
          
          // Build description from available fields
          const description = snippet || result.about || result.job_details || title || 'No description available';

          return {
            _id: `serp_${Date.now()}_${index}`, // Temporary ID for SERP results
            title: title,
            description: description,
            summary: snippet || description.substring(0, 200),
            type: oppType,
            company: company,
            location: location,
            remote: isRemote,
            domain: domain,
            url: url,
            source: 'google', // Mark as from Google/SERP
            salary: salary,
            requirements: [],
            benefits: [],
            // SERP-specific fields
            snippet: snippet,
            displayUrl: result.displayed_link || url,
            rank: result.position || result.rank || index,
            isSerpResult: true, // Flag to indicate this is a live SERP result
            createdAt: new Date(), // Use current time
          };
        });

      return opportunities;
    } catch (error) {
      console.error('Error searching with SerpApi:', error.message);
      // Don't throw - return empty array so search can continue with other methods
      return [];
    }
  }

  /**
   * Run a single discovery query using SerpApi
   */
  async discoverFromQuery({ query, source, type }) {
    if (!this.enabled) {
      console.log(`  ⚠️  Discovery skipped (SerpApi not configured) for: ${query}`);
      return { discovered: 0, queued: 0, errors: 0 };
    }

    const results = {
      discovered: 0,
      queued: 0,
      errors: 0,
      urls: [],
    };

    try {
      console.log(`  🔍 Discovering from: "${query}" (${source}/${type})`);

      // SerpApi REST API request
      const params = {
        q: query,
        num: 50, // Max results per query
        engine: 'google',
        safe: 'active',
        api_key: this.apiKey,
      };

      // Execute HTTP request to SerpApi
      const response = await axios.get(this.baseUrl, { params, timeout: 30000 });
      const searchResults = response.data;

      // Check for errors in response
      if (searchResults.error) {
        throw new Error(searchResults.error);
      }

      // Extract organic results
      const organicResults = searchResults.organic_results || [];
      
      console.log(`    ✓ Found ${organicResults.length} results from SerpApi`);

      for (const result of organicResults) {
        try {
          const url = result.link || result.url;
          if (!url || !url.startsWith('http')) {
            continue;
          }

          // Check if already discovered
          const existing = await SerpResult.findOne({ url });
          if (existing) {
            continue; // Skip duplicates
          }

          // Determine opportunity type if not specified
          let oppType = type;
          if (oppType === 'unknown' || !oppType) {
            oppType = this.inferOpportunityType(url, result.title || '', result.snippet || '');
          }

          // Create new discovery record
          const serpResult = new SerpResult({
            query,
            source,
            opportunityType: oppType,
            url,
            title: result.title || 'Untitled',
            snippet: result.snippet || result.description || '',
            rank: result.position || 0,
            status: 'discovered',
            metadata: {
              displayUrl: result.displayed_link,
              cachedUrl: result.cached_page_link,
            },
          });

          await serpResult.save();
          results.discovered++;
          results.urls.push(url);

          // Auto-queue for scraping if it's from a known source we scrape
          const knownSources = ['devpost', 'internshala', 'remoteok', 'unstop'];
          if (knownSources.includes(source)) {
            serpResult.status = 'queued';
            await serpResult.save();
            results.queued++;
          }

        } catch (error) {
          console.error(`    ⚠️  Error processing result: ${error.message}`);
          results.errors++;
        }
      }

      console.log(`    ✓ Discovered ${results.discovered} new URLs (${results.queued} queued)`);

    } catch (error) {
      console.error(`    ❌ Discovery error for "${query}": ${error.message}`);
      results.errors++;
    }

    return results;
  }

  /**
   * Infer opportunity type from URL, title, and snippet
   */
  inferOpportunityType(url, title, snippet) {
    const text = `${url} ${title} ${snippet}`.toLowerCase();

    if (text.includes('hackathon') || text.includes('competition') || text.includes('contest')) {
      return 'hackathon';
    }
    if (text.includes('internship') || text.includes('intern')) {
      return 'internship';
    }
    if (text.includes('job') || text.includes('career') || text.includes('position') || text.includes('opening')) {
      return 'job';
    }

    return 'unknown';
  }

  /**
   * Run all discovery queries
   */
  async runDiscovery(batchSize = 5) {
    if (!this.enabled) {
      console.log('⚠️  Discovery service is disabled (SERPAPI_API_KEY not configured)');
      return {
        totalQueries: 0,
        totalDiscovered: 0,
        totalQueued: 0,
        totalErrors: 0,
      };
    }

    console.log('\n🔍 Starting URL Discovery Process...\n');
    console.log(`📋 Running ${this.discoveryQueries.length} discovery queries...\n`);

    const summary = {
      totalQueries: this.discoveryQueries.length,
      totalDiscovered: 0,
      totalQueued: 0,
      totalErrors: 0,
    };

    // Process queries in batches to avoid rate limiting
    for (let i = 0; i < this.discoveryQueries.length; i += batchSize) {
      const batch = this.discoveryQueries.slice(i, i + batchSize);
      
      console.log(`\n📦 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(this.discoveryQueries.length / batchSize)}`);

      const batchPromises = batch.map(query => this.discoverFromQuery(query));
      const batchResults = await Promise.all(batchPromises);

      for (const result of batchResults) {
        summary.totalDiscovered += result.discovered;
        summary.totalQueued += result.queued;
        summary.totalErrors += result.errors;
      }

      // Rate limiting between batches
      if (i + batchSize < this.discoveryQueries.length) {
        await this.sleep(2000); // 2 second delay between batches
      }
    }

    console.log('\n✅ Discovery process completed!');
    console.log(`   📊 Summary:`);
    console.log(`   - Queries executed: ${summary.totalQueries}`);
    console.log(`   - URLs discovered: ${summary.totalDiscovered}`);
    console.log(`   - URLs queued: ${summary.totalQueued}`);
    console.log(`   - Errors: ${summary.totalErrors}\n`);

    return summary;
  }

  /**
   * Get URLs queued for scraping
   */
  async getQueuedUrls(limit = 100) {
    const queued = await SerpResult.find({ status: 'queued' })
      .sort({ discoveredAt: 1 })
      .limit(limit)
      .lean();

    return queued.map(item => ({
      url: item.url,
      source: item.source,
      type: item.opportunityType,
      serpResultId: item._id,
    }));
  }

  /**
   * Mark a discovered URL as scraped
   */
  async markAsScraped(serpResultId, opportunityId) {
    await SerpResult.findByIdAndUpdate(serpResultId, {
      status: 'scraped',
      scrapedAt: new Date(),
      opportunityId,
    });
  }

  /**
   * Mark a discovered URL as failed
   */
  async markAsFailed(serpResultId, errorMessage) {
    await SerpResult.findByIdAndUpdate(serpResultId, {
      status: 'failed',
      errorMessage,
    });
  }

  /**
   * Get discovery statistics
   */
  async getStats(days = 7) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const [
      totalDiscovered,
      totalScraped,
      totalQueued,
      totalFailed,
      bySource,
    ] = await Promise.all([
      SerpResult.countDocuments({ discoveredAt: { $gte: since } }),
      SerpResult.countDocuments({ status: 'scraped', discoveredAt: { $gte: since } }),
      SerpResult.countDocuments({ status: 'queued', discoveredAt: { $gte: since } }),
      SerpResult.countDocuments({ status: 'failed', discoveredAt: { $gte: since } }),
      SerpResult.aggregate([
        { $match: { discoveredAt: { $gte: since } } },
        {
          $group: {
            _id: '$source',
            discovered: { $sum: 1 },
            scraped: { $sum: { $cond: [{ $eq: ['$status', 'scraped'] }, 1, 0] } },
            queued: { $sum: { $cond: [{ $eq: ['$status', 'queued'] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    const bySourceMap = {};
    for (const item of bySource) {
      bySourceMap[item._id] = {
        discovered: item.discovered,
        scraped: item.scraped,
        queued: item.queued,
        failed: item.failed,
      };
    }

    return {
      period: `Last ${days} days`,
      since: since.toISOString(),
      totalDiscovered,
      totalScraped,
      totalQueued,
      totalFailed,
      bySource: bySourceMap,
    };
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export default new DiscoveryService();

