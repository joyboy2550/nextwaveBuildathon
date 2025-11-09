import { load } from 'cheerio';
import { BaseScraper } from './base-scraper.js';

/**
 * Microsoft Jobs Scraper
 * Scrapes jobs from Microsoft Careers page
 */
export class MicrosoftJobsScraper extends BaseScraper {
  constructor() {
    super('Microsoft Jobs Scraper', 'microsoft');
    this.baseUrl = 'https://careers.microsoft.com/us/en/search';
    // Try multiple possible API endpoints
    this.apiUrls = [
      'https://careers.microsoft.com/professionals/us/en/api/search',
      'https://careers.microsoft.com/us/en/api/jobs',
      'https://careers.microsoft.com/us/en/api/search-results',
    ];
  }

  /**
   * Fetch jobs from Microsoft Careers
   */
  async fetch() {
    const jobs = [];

    // Skip API for now - Microsoft API requires authentication or has changed
    // Go straight to HTML scraping which is more reliable
    console.log(`  📄 Using HTML scraping for Microsoft Careers (API requires authentication)...`);
    try {
      // Try different Microsoft Careers URLs
      const urls = [
        `${this.baseUrl}?keywords=software%20engineer`,
        'https://careers.microsoft.com/us/en/search-results?keywords=software%20engineer',
        'https://careers.microsoft.com/professionals/us/en/search?keywords=software%20engineer',
      ];

      let html = null;
      let $ = null;

      for (const url of urls) {
        try {
          console.log(`  📄 Trying URL: ${url}...`);
          html = await this.fetchWithRetry(url);
          $ = load(html);
          
          // Check if we got valid HTML
          const pageTitle = $('title').text() || '';
          if (pageTitle && pageTitle.length > 0) {
            console.log(`    ✓ Got valid HTML from ${url}`);
            break;
          }
        } catch (error) {
          console.log(`    ⚠️ Failed ${url}: ${error.message}`);
          if (url === urls[urls.length - 1]) {
            throw error; // Last URL failed
          }
        }
      }

      if (!$) {
        throw new Error('Could not fetch valid HTML from any Microsoft Careers URL');
      }

      // Microsoft Careers page selectors
      const jobSelectors = [
        '.job-tile',
        '.job-card',
        '[class*="job"]',
        'article',
        '[data-job-id]',
      ];

      for (const selector of jobSelectors) {
        const $items = $(selector);
        if ($items.length > 0) {
          console.log(`    Using selector: ${selector} (found ${$items.length} items)`);

          $items.each((i, el) => {
            try {
              const $item = $(el);
              
              const title = $item.find('h2, h3, [class*="title"]').first().text().trim() ||
                           $item.find('a').first().text().trim();
              let url = $item.find('a').first().attr('href') || '';

              if (!title || !url) return;

              if (!url.startsWith('http')) {
                url = url.startsWith('/') ? `https://careers.microsoft.com${url}` : `https://careers.microsoft.com/${url}`;
              }

              const company = 'Microsoft';
              const location = $item.find('[class*="location"]').first().text().trim() || 'Not specified';
              const description = $item.find('[class*="description"], p').first().text().trim() ||
                                 $item.text().substring(0, 500);

              jobs.push({
                title: title.substring(0, 200),
                url: url,
                description: description.substring(0, 2000),
                summary: description.substring(0, 500),
                type: 'job',
                company: company,
                location: location,
                remote: location.toLowerCase().includes('remote') ||
                       location.toLowerCase().includes('usa') === false,
                source: 'microsoft',
                domain: this.classifyDomain(title + ' ' + description),
                createdAt: new Date(),
                updatedAt: new Date(),
              });
            } catch (error) {
              console.error(`    ⚠️ Error parsing job: ${error.message}`);
            }
          });

          break; // Found jobs with this selector
        }
      }

      await this.sleep(this.rateLimit);
    } catch (error) {
      console.error(`  ❌ Error fetching jobs: ${error.message}`);
    }

    if (jobs.length === 0) {
      throw new Error('No jobs found from Microsoft Careers');
    }

    this.results.details.pagesProcessed = 1;
    return jobs;
  }

  /**
   * Process job from API response
   */
  processJob(job) {
    const title = job.title || job.jobTitle || job.position || '';
    let url = job.url || job.jobUrl || job.applyUrl || '';
    
    if (url && !url.startsWith('http')) {
      url = url.startsWith('/') ? `https://careers.microsoft.com${url}` : `https://careers.microsoft.com/${url}`;
    }

    if (!title || !url) return null;

    const description = job.description || job.jobDescription || 
                       job.summary || job.overview || 
                       'Job opportunity at Microsoft';
    
    const location = job.location || job.locationName || 
                    job.city || 'Not specified';
    
    const remote = job.isRemote || job.remote || 
                  location.toLowerCase().includes('remote') ||
                  location.toLowerCase().includes('redmond') === false;

    return {
      title: title.substring(0, 200),
      url: url,
      description: description.substring(0, 5000),
      summary: (description || '').substring(0, 500),
      type: 'job',
      company: 'Microsoft',
      location: location,
      remote: remote,
      source: 'microsoft',
      domain: this.classifyDomain(title + ' ' + description),
      requirements: job.requirements ? (Array.isArray(job.requirements) ? job.requirements : [job.requirements]) : undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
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
      requirements: job.requirements,
      createdAt: job.createdAt || new Date(),
      updatedAt: new Date(),
    };
  }
}

