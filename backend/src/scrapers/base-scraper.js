import axios from 'axios';
import Opportunity from '../models/Opportunity.js';
import ScrapingLog from '../models/ScrapingLog.js';
import stringSimilarityPkg from 'string-similarity';
import { generateEmbedding, generateBatchEmbeddings } from '../config/openai.js';

const { compareTwoStrings: stringSimilarity } = stringSimilarityPkg;

/**
 * Base Scraper Class
 * Provides common functionality for all scrapers
 */
export class BaseScraper {
  constructor(name, source) {
    this.name = name;
    this.source = source;
    this.timeout = 30000; // 30 seconds
    this.rateLimit = 2000; // ms between requests
    this.results = {
      success: false,
      totalScraped: 0,
      totalNew: 0,
      totalDuplicates: 0,
      totalErrors: 0,
      errorMessage: null,
      durationMs: 0,
      details: {
        pagesProcessed: 0,
        itemsProcessed: 0,
        fuzzyMatches: 0,
        urlMatches: 0,
      },
    };
  }

  /**
   * Sleep utility for rate limiting
   */
  async sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Fetch with retry logic
   * @param {string} url - URL to fetch
   * @param {number} retries - Number of retry attempts
   * @param {number} backoffMs - Initial backoff time in ms
   * @param {boolean} expectJson - Whether to expect JSON response (default: false for HTML)
   */
  async fetchWithRetry(url, retries = 3, backoffMs = 1000, expectJson = false) {
    for (let i = 0; i < retries; i++) {
      try {
        const response = await axios.get(url, {
          timeout: this.timeout,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': expectJson ? 'application/json' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
          },
        });
        
        // Handle JSON response if expected
        if (expectJson) {
          // If response is already parsed JSON, return it
          if (typeof response.data === 'object' && !Array.isArray(response.data) && response.data.data) {
            // RemoteOK sometimes wraps data in { data: [...] }
            return response.data.data;
          }
          // If it's a string, try to parse it
          if (typeof response.data === 'string') {
            // RemoteOK API sometimes returns JSON with leading whitespace or special chars
            const cleaned = response.data.trim();
            if (cleaned.startsWith('[') || cleaned.startsWith('{')) {
              return JSON.parse(cleaned);
            }
            // Sometimes it's wrapped in callback or has prefix
            const jsonMatch = cleaned.match(/\[.*\]|\{.*\}/);
            if (jsonMatch) {
              return JSON.parse(jsonMatch[0]);
            }
            throw new Error('Unable to parse JSON from response');
          }
          return response.data;
        }
        
        return response.data;
      } catch (error) {
        if (i === retries - 1) {
          console.error(`  ❌ Final attempt failed: ${error.message}`);
          throw error;
        }

        const waitTime = backoffMs * Math.pow(2, i);
        console.log(
          `  ⏳ Retry ${i + 1}/${retries} after ${waitTime}ms...`
        );
        await this.sleep(waitTime);
      }
    }
  }

  /**
   * Fuzzy match URLs to detect duplicates
   */
  async isDuplicate(opportunity) {
    const { title, company, url } = opportunity;

    try {
      // 1. Exact URL match (fastest)
      const exactMatch = await Opportunity.findOne({ url });
      if (exactMatch) {
        this.results.details.urlMatches++;
        return true;
      }

      // 2. Fuzzy match on title + company (more thorough)
      if (title && company) {
        const searchKey = `${title} ${company}`.toLowerCase().trim();

        const existingOpps = await Opportunity.find(
          { source: this.source },
          { title: 1, company: 1 }
        ).lean();

        for (const existing of existingOpps) {
          const existingKey = `${existing.title} ${existing.company}`
            .toLowerCase()
            .trim();

          const similarity = stringSimilarity(searchKey, existingKey);

          // 90% match = likely duplicate
          if (similarity > 0.9) {
            this.results.details.fuzzyMatches++;
            return true;
          }
        }
      }

      return false;
    } catch (error) {
      console.error(`  ❌ Duplicate check error: ${error.message}`);
      return false; // Assume not duplicate on error
    }
  }

  /**
   * Normalize opportunity to standard schema
   * Subclasses should override this
   */
  async normalize(rawItem) {
    throw new Error('Subclass must implement normalize()');
  }

  /**
   * Fetch data from source
   * Subclasses should override this
   */
  async fetch() {
    throw new Error('Subclass must implement fetch()');
  }

  /**
   * Main scraper run method
   */
  async run() {
    const startTime = Date.now();
    console.log(`\n🚀 Starting ${this.name}...`);

    try {
      // 1. Fetch raw data
      const rawData = await this.fetch();
      this.results.details.itemsProcessed = rawData.length;

      // 2. Normalize and deduplicate
      console.log(`  📦 Processing ${rawData.length} items...`);
      const opportunities = [];

      for (const item of rawData) {
        try {
          const normalized = await this.normalize(item);

          // Check for duplicates
          const isDuplicate = await this.isDuplicate(normalized);
          if (isDuplicate) {
            this.results.totalDuplicates++;
            continue;
          }

          opportunities.push(normalized);
          this.results.totalScraped++;
        } catch (error) {
          console.error(`  ⚠️ Error normalizing item: ${error.message}`);
          this.results.totalErrors++;
        }

        // Rate limiting
        await this.sleep(this.rateLimit / rawData.length);
      }

      // 3. Store in database (generate embeddings in batch before insert)
      console.log(`  💾 Storing ${opportunities.length} new opportunities...`);
      
      // Generate embeddings in batch for cost efficiency
      // Note: If embeddings fail, we still store opportunities without them
      if (opportunities.length > 0) {
        try {
          console.log(`  🧠 Generating embeddings in batch (${opportunities.length} items)...`);
          const embeddingTexts = opportunities.map(opp => 
            `${opp.title || ''} ${opp.domain || ''} ${opp.description || ''}`.substring(0, 8191)
          );
          
          const embeddings = await generateBatchEmbeddings(embeddingTexts);
          
          // Attach embeddings to opportunities
          opportunities.forEach((opp, idx) => {
            if (embeddings[idx]) {
              opp.embedding = embeddings[idx];
            }
          });
          
          console.log(`  ✅ Batch embeddings generated successfully`);
        } catch (e) {
          console.error(`  ⚠️ Batch embedding generation failed: ${e.message}`);
          console.log(`  ⚠️ Continuing without embeddings (opportunities will still be stored)...`);
          
          // Only try individual embeddings if we have a small number
          if (opportunities.length <= 5) {
            console.log(`  ⚠️ Attempting individual embeddings for ${opportunities.length} items...`);
            for (const opp of opportunities) {
              try {
                const embeddingText = `${opp.title || ''} ${opp.domain || ''} ${opp.description || ''}`.substring(0, 8191);
                opp.embedding = await generateEmbedding(embeddingText);
              } catch (err) {
                // Silently continue without embedding - opportunity will still be stored
              }
            }
          }
        }
      }
      
      // Store opportunities in database (even without embeddings if embedding generation failed)
      let storedCount = 0;
      for (const opp of opportunities) {
        try {
          await Opportunity.create(opp);
          storedCount++;
          this.results.totalNew++;
        } catch (error) {
          if (error.code !== 11000) {
            // Ignore duplicate key errors
            console.error(`  ⚠️ Error storing opportunity: ${error.message}`);
            this.results.totalErrors++;
          }
        }
      }

      this.results.success = true;
      this.results.durationMs = Date.now() - startTime;

      console.log(`✅ ${this.name} completed:`);
      console.log(`   - Scraped: ${this.results.totalScraped}`);
      console.log(`   - New: ${this.results.totalNew}`);
      console.log(`   - Duplicates: ${this.results.totalDuplicates}`);
      console.log(`   - Errors: ${this.results.totalErrors}`);
      console.log(`   - Duration: ${this.results.durationMs}ms`);

      return this.results;
    } catch (error) {
      this.results.success = false;
      this.results.errorMessage = error.message;
      this.results.durationMs = Date.now() - startTime;

      console.error(`❌ ${this.name} failed: ${error.message}`);

      return this.results;
    } finally {
      // Log to database
      await this.logResults();
    }
  }

  /**
   * Log scraping results to database
   */
  async logResults() {
    try {
      await ScrapingLog.create({
        source: this.source,
        status: this.results.success ? 'success' : 'failure',
        totalScraped: this.results.totalScraped,
        totalNew: this.results.totalNew,
        totalDuplicates: this.results.totalDuplicates,
        totalErrors: this.results.totalErrors,
        durationMs: this.results.durationMs,
        errorMessage: this.results.errorMessage,
        details: this.results.details,
      });
    } catch (error) {
      console.error(`Failed to log scraping results: ${error.message}`);
    }
  }
}