import { load } from 'cheerio';
import { BaseScraper } from './base-scraper.js';

/**
 * Google Jobs Scraper
 * Scrapes jobs from Google's job search aggregator
 * Note: Google Jobs aggregates from multiple sources, so we scrape their search results
 */
export class GoogleJobsScraper extends BaseScraper {
  constructor() {
    super('Google Jobs Scraper', 'google');
    this.baseUrl = 'https://www.google.com/search';
  }

  /**
   * Fetch jobs from Google Jobs
   * Note: Google Jobs is primarily an aggregator and may require different approaches
   */
  async fetch() {
    const jobs = [];

    // Try using Google Jobs search with specific job search terms
    const searchTerms = [
      'software engineer jobs',
      'developer jobs remote',
      'data scientist jobs',
    ];

    for (const term of searchTerms.slice(0, 2)) { // Limit to 2 searches
      try {
        // Google Jobs search URL
        const url = `${this.baseUrl}?q=${encodeURIComponent(term)}&ibp=htl;jobs&hl=en`;
        console.log(`  📄 Fetching jobs for: ${term}...`);

        const html = await this.fetchWithRetry(url);
        const $ = load(html);

        // Google Jobs typically embeds structured data or uses specific classes
        // Try multiple approaches
        let foundJobs = false;

        // Approach 1: Look for job listing containers
        const jobSelectors = [
          '[data-sokoban-container]',
          '.xpdopen',
          '[data-ved]',
          '.g[data-ved]',
          '.mnr-c',
          '[jscontroller]',
        ];

        for (const selector of jobSelectors) {
          const $items = $(selector);
          if ($items.length > 0) {
            console.log(`    Trying selector: ${selector} (found ${$items.length} items)`);

            $items.each((i, el) => {
              try {
                const $item = $(el);
                
                // Skip if doesn't look like a job listing
                const text = $item.text().toLowerCase();
                if (!text.includes('job') && !text.includes('engineer') && !text.includes('developer')) {
                  return;
                }
                
                // Extract job details
                const title = $item.find('h2, h3, [class*="title"], [role="heading"]').first().text().trim() ||
                            $item.find('a').first().text().trim();
                
                const $link = $item.find('a').first();
                let url = $link.attr('href') || '';
                
                // Clean Google redirect URLs
                if (url.startsWith('/url?q=')) {
                  const match = url.match(/\/url\?q=([^&]+)/);
                  if (match) url = decodeURIComponent(match[1]);
                }
                
                // Skip if not a valid job listing
                if (!title || !url || title.length < 5) return;
                if (!url.startsWith('http') && !url.startsWith('/url')) return;

                // Clean URL if still a Google redirect
                if (url.startsWith('/url')) {
                  url = ''; // Skip Google redirects
                }
                
                if (!url) return;

                // Extract company and location from text
                const itemText = $item.text();
                const companyMatch = itemText.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/);
                const company = companyMatch ? companyMatch[0] : 'Company';
                
                const locationMatch = itemText.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z]{2})/);
                const location = locationMatch ? locationMatch[0] : 'Not specified';
                
                const description = $item.find('[class*="description"], [class*="summary"], p').first().text().trim() ||
                                  itemText.substring(0, 500);

                // Only add if we have a valid external URL
                if (url.startsWith('http') && !url.includes('google.com')) {
                  jobs.push({
                    title: title.substring(0, 200),
                    url: url,
                    description: description.substring(0, 2000),
                    summary: description.substring(0, 500),
                    type: 'job',
                    company: company,
                    location: location,
                    remote: location.toLowerCase().includes('remote') ||
                           location.toLowerCase().includes('online'),
                    source: 'google',
                    domain: this.classifyDomain(title + ' ' + description),
                    createdAt: new Date(),
                    updatedAt: new Date(),
                  });
                  foundJobs = true;
                }
              } catch (error) {
                console.error(`    ⚠️ Error parsing job: ${error.message}`);
              }
            });

            if (foundJobs) {
              console.log(`    ✓ Found ${jobs.length} jobs with selector: ${selector}`);
              break; // Found jobs with this selector
            }
          }
        }

        if (!foundJobs) {
          console.log(`    ⚠️ No jobs found for "${term}" (Google Jobs may require JavaScript or have changed structure)`);
        }

        await this.sleep(this.rateLimit * 3); // Be very respectful to Google
      } catch (error) {
        console.error(`  ❌ Error fetching jobs for "${term}": ${error.message}`);
      }
    }

    if (jobs.length === 0) {
      throw new Error('No jobs found from Google Jobs');
    }

    this.results.details.pagesProcessed = searchTerms.length;
    return jobs;
  }

  /**
   * Classify domain based on title and description
   */
  classifyDomain(text) {
    const textLower = text.toLowerCase();
    
    if (textLower.includes('data') || textLower.includes('analytics')) return 'data-science';
    if (textLower.includes('ml') || textLower.includes('machine learning') || textLower.includes('ai')) return 'machine-learning';
    if (textLower.includes('product')) return 'product';
    if (textLower.includes('design') || textLower.includes('ui') || textLower.includes('ux')) return 'design';
    if (textLower.includes('marketing')) return 'marketing';
    if (textLower.includes('sales')) return 'sales';
    if (textLower.includes('finance') || textLower.includes('fintech')) return 'finance';
    
    return 'software-engineering';
  }

  /**
   * Normalize job data to Opportunity schema
   */
  async normalize(job) {
    return {
      title: job.title,
      description: job.description,
      summary: job.summary,
      type: job.type,
      company: job.company,
      location: job.location,
      remote: job.remote,
      source: this.source,
      domain: job.domain || 'software-engineering',
      url: job.url,
      deadline: job.deadline || null,
      createdAt: job.createdAt || new Date(),
      updatedAt: new Date(),
    };
  }
}

