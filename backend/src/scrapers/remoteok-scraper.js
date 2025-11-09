import { BaseScraper } from './base-scraper.js';

/**
 * RemoteOK Job Scraper
 * Scrapes remote jobs from remoteok.com
 * Uses their public JSON API - very easy!
 */
export class RemoteOKScraper extends BaseScraper {
  constructor() {
    super('RemoteOK Scraper', 'remoteok');
    // Try multiple possible API endpoints
    this.apiUrls = [
      'https://remoteok.io/api',
      'https://remoteok.com/api',
      'https://remoteok.com/api/jobs',
      'https://remoteok.io/api/jobs',
    ];
    this.tags = ['software', 'developer', 'engineer', 'data', 'ml'];
  }

  /**
   * Fetch jobs from RemoteOK API
   */
  async fetch() {
    // Try multiple API endpoints
    for (const apiUrl of this.apiUrls) {
      try {
        console.log(`  📄 Trying RemoteOK API: ${apiUrl}...`);

        // RemoteOK provides a simple JSON API
        // Note: RemoteOK API sometimes requires specific headers or returns data in different format
        const apiJobs = await this.fetchWithRetry(apiUrl, 3, 1000, true);

        // Handle different response formats
        let jobsArray = [];
        if (Array.isArray(apiJobs)) {
          jobsArray = apiJobs;
        } else if (apiJobs && Array.isArray(apiJobs.data)) {
          jobsArray = apiJobs.data;
        } else if (apiJobs && typeof apiJobs === 'object') {
          // Sometimes it's an object with keys
          jobsArray = Object.values(apiJobs).filter(item => item && typeof item === 'object');
        }

        if (!Array.isArray(jobsArray) || jobsArray.length === 0) {
          console.log(`    ⚠️ Invalid API response format from ${apiUrl}, trying next endpoint...`);
          continue; // Try next URL
        }

        console.log(`    ✓ Retrieved ${jobsArray.length} jobs from RemoteOK`);

        const jobs = [];

        // Filter and process jobs
        for (const job of jobsArray) {
          try {
            // Skip invalid items
            if (!job || typeof job !== 'object') continue;
            
            // Skip metadata items (RemoteOK sometimes includes metadata as first item)
            if (job.id === 'meta' || job.id === 0 || job.id === null) continue;

            // Skip non-relevant jobs
            if (this.shouldSkipJob(job)) continue;

            // Build full URL - try different URL formats
            let fullUrl = job.url || '';
            if (!fullUrl) {
              const jobSlug = job.slug || job.id;
              if (jobSlug) {
                // Try different URL patterns
                fullUrl = `https://remoteok.com/remote-jobs/${jobSlug}`;
                if (!fullUrl.includes('http')) {
                  fullUrl = `https://remoteok.io/remote-jobs/${jobSlug}`;
                }
              }
            }
            
            // Ensure URL is complete
            if (fullUrl && !fullUrl.startsWith('http')) {
              fullUrl = `https://remoteok.com${fullUrl}`;
            }

            const processedJob = {
              title: job.position || job.title || '',
              url: fullUrl || '',
              description: this.extractDescription(job),
              company: job.company || 'Unknown',
              location: 'Remote',
              remote: true,
              salary: job.salary || job.pay || 'Not specified',
              tags: job.tags || [],
            };

            if (processedJob.title && processedJob.url) {
              jobs.push(processedJob);
            }
          } catch (error) {
            console.error(`    ⚠️ Error processing job: ${error.message}`);
          }
        }

        this.results.details.pagesProcessed = 1;

        if (jobs.length === 0) {
          console.log(`    ⚠️ No relevant jobs found from ${apiUrl}, trying next endpoint...`);
          continue; // Try next URL
        }

        console.log(`  ✅ Successfully fetched ${jobs.length} jobs from ${apiUrl}`);
        return jobs;
      } catch (error) {
        console.log(`    ⚠️ Failed to fetch from ${apiUrl}: ${error.message}`);
        // Continue to next URL unless this is the last one
        if (apiUrl === this.apiUrls[this.apiUrls.length - 1]) {
          // Last URL failed, throw error
          console.error(`  ❌ All RemoteOK API endpoints failed`);
          throw new Error(`All RemoteOK API endpoints failed. Last error: ${error.message}`);
        }
      }
    }
    
    // If we get here, all endpoints failed
    throw new Error('All RemoteOK API endpoints failed');
  }

  /**
   * Extract description from job object
   */
  extractDescription(job) {
    if (job.description) return job.description.substring(0, 2000);
    if (job.description_plain) return job.description_plain.substring(0, 2000);
    
    // Try to build from available fields
    const parts = [];
    if (job.position) parts.push(job.position);
    if (job.company) parts.push(`at ${job.company}`);
    if (job.location) parts.push(`(${job.location})`);
    if (job.salary || job.pay) parts.push(`Salary: ${job.salary || job.pay}`);
    
    return parts.join(' ') || 'Remote opportunity';
  }

  /**
   * Determine if a job should be included
   */
  shouldSkipJob(job) {
    // Skip if missing essential fields
    const title = (job.position || job.title || '').toLowerCase();
    if (!title) return true;

    // Skip if it's metadata item (RemoteOK sometimes includes this)
    if (job.id === 'meta' || job === null || typeof job !== 'object') return true;

    const tags = (job.tags || []).join(' ').toLowerCase();
    const description = (job.description || job.description_plain || '').toLowerCase();
    const searchText = `${title} ${tags} ${description}`;

    // Check if it's tech-related
    const techKeywords = [
      'developer',
      'engineer',
      'programmer',
      'analyst',
      'designer',
      'data',
      'ml',
      'machine learning',
      'ai',
      'artificial intelligence',
      'javascript',
      'python',
      'java',
      'react',
      'node',
      'fullstack',
      'full stack',
      'backend',
      'back-end',
      'frontend',
      'front-end',
      'devops',
      'dev ops',
      'qa',
      'quality assurance',
      'tester',
      'testing',
      'manager',
      'lead',
      'architect',
      'software',
      'web',
      'mobile',
      'ios',
      'android',
    ];

    return !techKeywords.some((keyword) => searchText.includes(keyword));
  }

  /**
   * Classify job domain based on title and tags
   */
  classifyDomain(job) {
    const searchText = `${job.title || ''} ${(job.tags || []).join(' ')}`.toLowerCase();

    if (searchText.includes('data'))
      return 'data-science';
    if (searchText.includes('ml') || searchText.includes('machine learning'))
      return 'machine-learning';
    if (searchText.includes('product'))
      return 'product';
    if (searchText.includes('design'))
      return 'design';
    if (searchText.includes('devops'))
      return 'software-engineering';
    if (searchText.includes('qa') || searchText.includes('test'))
      return 'software-engineering';

    return 'software-engineering';
  }

  /**
   * Normalize RemoteOK job to Opportunity schema
   */
  async normalize(job) {
    return {
      title: job.title.substring(0, 200),
      description: job.description.substring(0, 2000) || job.title,
      type: 'job',
      company: job.company,
      location: job.location,
      remote: job.remote,
      source: this.source,
      domain: this.classifyDomain(job),
      salary: job.salary,
      url: job.url,
      requirements: job.tags || [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}