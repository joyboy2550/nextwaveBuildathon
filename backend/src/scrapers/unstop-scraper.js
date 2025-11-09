import { load } from 'cheerio';
import { BaseScraper } from './base-scraper.js';

/**
 * Unstop Scraper
 * Scrapes hackathons, jobs, and internships from unstop.com
 */
export class UnstopScraper extends BaseScraper {
  constructor() {
    super('Unstop Scraper', 'unstop');
    this.baseUrl = 'https://unstop.com';
    this.apiBaseUrl = 'https://unstop.com/api/public/opportunity/search-result';
  }

  /**
   * Fetch opportunities from Unstop
   */
  async fetch() {
    const opportunities = [];

    // Unstop API uses different endpoints for different opportunity types
    const opportunityTypes = [
      { type: 'hackathons', oppType: 'hackathon' },
      { type: 'jobs', oppType: 'job' },
      { type: 'internships', oppType: 'internship' },
      { type: 'competitions', oppType: 'hackathon' },
    ];

    // Fetch from API for each type
    for (const { type, oppType } of opportunityTypes.slice(0, 3)) { // Limit to 3 types
      try {
        let page = 1;
        const maxPages = 3; // Limit to 3 pages per type

        while (page <= maxPages) {
          try {
            const apiUrl = `${this.apiBaseUrl}?opportunity=${type}&page=${page}&per_page=20&oppstatus=open`;
            console.log(`  📄 Fetching ${type} (page ${page}) from Unstop API...`);

            // Use fetchWithRetry with proper headers for Unstop API
            const axios = await import('axios');
            const response = await axios.default.get(apiUrl, {
              timeout: this.timeout,
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json',
                'Accept-Language': 'en-US,en;q=0.9',
                'Referer': `https://unstop.com/${type}`,
                'Origin': 'https://unstop.com',
              },
            });

            const apiResponse = response.data;

            // Debug: Log response structure
            console.log(`    API Response keys: ${Object.keys(apiResponse || {}).join(', ')}`);
            if (apiResponse && typeof apiResponse === 'object') {
              console.log(`    Response type: ${typeof apiResponse}, isArray: ${Array.isArray(apiResponse)}`);
            }

            // Handle API response format - Unstop might return data differently
            let oppsArray = [];
            if (Array.isArray(apiResponse)) {
              oppsArray = apiResponse;
            } else if (apiResponse && Array.isArray(apiResponse.data)) {
              oppsArray = apiResponse.data;
            } else if (apiResponse && Array.isArray(apiResponse.results)) {
              oppsArray = apiResponse.results;
            } else if (apiResponse && Array.isArray(apiResponse.items)) {
              oppsArray = apiResponse.items;
            } else if (apiResponse && apiResponse.data && typeof apiResponse.data === 'object') {
              // Sometimes data is an object with nested arrays
              if (Array.isArray(apiResponse.data.data)) {
                oppsArray = apiResponse.data.data;
              } else if (Array.isArray(apiResponse.data.items)) {
                oppsArray = apiResponse.data.items;
              } else if (Array.isArray(apiResponse.data.results)) {
                oppsArray = apiResponse.data.results;
              }
            } else if (apiResponse && typeof apiResponse === 'object') {
              // Try to find array in response - check all nested levels
              const findArray = (obj) => {
                if (Array.isArray(obj)) return obj;
                if (typeof obj !== 'object' || obj === null) return null;
                for (const key of Object.keys(obj)) {
                  if (Array.isArray(obj[key]) && obj[key].length > 0) {
                    return obj[key];
                  }
                  const nested = findArray(obj[key]);
                  if (nested) return nested;
                }
                return null;
              };
              const foundArray = findArray(apiResponse);
              if (foundArray) {
                oppsArray = foundArray;
              }
            }

            if (Array.isArray(oppsArray) && oppsArray.length === 0) {
              console.log(`    No more ${type} found on page ${page}`);
              break; // No more results
            }

            if (Array.isArray(oppsArray) && oppsArray.length > 0) {
              console.log(`    ✓ Retrieved ${oppsArray.length} ${type} from API (page ${page})`);

              for (const opp of oppsArray) {
                try {
                  const processed = this.processOpportunity(opp, oppType);
                  if (processed) {
                    opportunities.push(processed);
                  }
                } catch (error) {
                  console.error(`    ⚠️ Error processing ${type}: ${error.message}`);
                }
              }

              // If we got fewer results than expected, might be last page
              if (oppsArray.length < 15) {
                break;
              }
            } else {
              // Debug: Log the actual response structure
              console.log(`    ⚠️ No array found in API response for ${type}`);
              console.log(`    Response structure: ${JSON.stringify(Object.keys(apiResponse || {})).substring(0, 200)}`);
              // Check if response has any data at all
              if (apiResponse && typeof apiResponse === 'object' && Object.keys(apiResponse).length > 0) {
                console.log(`    Response has ${Object.keys(apiResponse).length} top-level keys`);
                // Maybe it's successful but empty - try next page or type
                break;
              } else {
                break; // Invalid response, try next type
              }
            }

            page++;
            await this.sleep(this.rateLimit);
          } catch (error) {
            console.error(`    ❌ Error fetching ${type} page ${page}: ${error.message}`);
            if (page === 1) break; // Fail if first page fails
            break;
          }
        }
      } catch (error) {
        console.error(`  ❌ Error fetching ${type}: ${error.message}`);
      }
    }

    if (opportunities.length > 0) {
      console.log(`  ✅ Successfully fetched ${opportunities.length} opportunities from Unstop API`);
      this.results.details.pagesProcessed = 1;
      return opportunities;
    }

    // Fallback to HTML scraping
    console.log(`  📄 Falling back to HTML scraping...`);
    const types = [
      { path: 'hackathons', type: 'hackathon' },
      { path: 'competitions', type: 'hackathon' },
      { path: 'jobs', type: 'job' },
      { path: 'internships', type: 'internship' },
    ];
    
    for (const { path, type } of types.slice(0, 3)) { // Limit to 3 types
      try {
        const url = `${this.baseUrl}/${path}`;
        console.log(`  📄 Fetching ${type} from ${url}...`);

        const html = await this.fetchWithRetry(url);
        const $ = load(html);

        // Try different selectors for Unstop
        const selectors = [
          '.opportunity-card',
          '.card',
          '.contest-card',
          '[class*="opportunity"]',
          '[class*="contest"]',
          '[class*="competition"]',
          'article',
          '.job-card',
          '.internship-card',
        ];

        let foundItems = false;

        for (const selector of selectors) {
          const $items = $(selector);
          if ($items.length > 0) {
            foundItems = true;
            console.log(`    Using selector: ${selector} (found ${$items.length} items)`);

            $items.each((i, el) => {
              try {
                const $item = $(el);
                
                // Try multiple ways to extract title
                let title = $item.find('h2, h3, h4, [class*="title"]').first().text().trim() ||
                           $item.find('a[href*="/competitions/"], a[href*="/hackathons/"], a[href*="/jobs/"], a[href*="/internships/"]').first().text().trim() ||
                           $item.find('a').first().text().trim();
                
                // Try multiple ways to extract URL
                let url = $item.find('a[href*="/competitions/"], a[href*="/hackathons/"], a[href*="/jobs/"], a[href*="/internships/"]').first().attr('href') ||
                         $item.find('a').first().attr('href') || '';

                if (!title || !url) return;

                // Clean URL
                if (!url.startsWith('http')) {
                  url = url.startsWith('/') ? `${this.baseUrl}${url}` : `${this.baseUrl}/${url}`;
                }

                const description = $item.find('[class*="description"], [class*="summary"], p').first().text().trim() || 
                                  $item.text().substring(0, 500);
                const company = $item.find('[class*="company"], [class*="organizer"], [class*="host"]').first().text().trim() || '';
                const location = $item.find('[class*="location"]').first().text().trim() || 'Not specified';
                
                // Try to extract deadline
                let deadline = null;
                const deadlineText = $item.find('[class*="deadline"], [class*="date"], [class*="end"]').first().text().trim() ||
                                   $item.find('time').attr('datetime') || '';
                if (deadlineText) {
                  try {
                    const parsed = new Date(deadlineText);
                    if (!isNaN(parsed.getTime())) deadline = parsed;
                  } catch (e) {
                    // Ignore date parsing errors
                  }
                }

                opportunities.push({
                  title: title.substring(0, 200),
                  url: url,
                  description: description.substring(0, 2000),
                  summary: description.substring(0, 500),
                  type: type,
                  company: company || 'Company',
                  location: location,
                  remote: location.toLowerCase().includes('remote') || 
                         location.toLowerCase().includes('online') ||
                         location.toLowerCase().includes('virtual'),
                  source: 'unstop',
                  domain: this.classifyDomain(title + ' ' + description),
                  deadline: deadline,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                });
              } catch (error) {
                console.error(`    ⚠️ Error parsing item: ${error.message}`);
              }
            });

            break; // Found items with this selector
          }
        }

        if (!foundItems) {
          console.log(`    ⚠️ No ${type} found on page`);
        }

        await this.sleep(this.rateLimit);
      } catch (error) {
        console.error(`  ❌ Error fetching ${type}: ${error.message}`);
      }
    }

    if (opportunities.length === 0) {
      throw new Error('No opportunities found from Unstop');
    }

    return opportunities;
  }

  /**
   * Process opportunity from API response
   */
  processOpportunity(opp, oppType = null) {
    // Extract title - try multiple fields
    const title = opp.title || 
                  opp.name || 
                  opp.opportunity_title ||
                  opp.contest_name ||
                  opp.job_title ||
                  '';
    
    // Extract URL - try multiple fields, prioritizing seo_url for proper formatting
    let url = opp.seo_url ||
              opp.public_url ||
              opp.url || 
              opp.slug || 
              opp.permalink ||
              opp.opportunity_url ||
              opp.contest_url ||
              '';
    
    // Build URL if we have a slug/path but no full URL
    if (!url && opp.public_url) {
      url = `${this.baseUrl}/${opp.public_url}`;
    } else if (!url && opp.slug) {
      url = `${this.baseUrl}/${oppType === 'hackathon' ? 'competitions' : oppType}/${opp.slug}`;
    } else if (url && !url.startsWith('http')) {
      url = `${this.baseUrl}${url.startsWith('/') ? url : '/' + url}`;
    }

    if (!title || !url) return null;

    // Use provided type or determine from data
    const type = oppType || 
                 (opp.opportunity_type === 'hackathon' || opp.opportunity_type === 'competition' ? 'hackathon' :
                  opp.opportunity_type === 'internship' ? 'internship' : 'job');

    // Extract description - try multiple fields
    const description = opp.description || 
                       (opp.seo_details && opp.seo_details[0] && opp.seo_details[0].description) ||
                       opp.overview || 
                       opp.summary || 
                       opp.brief_description ||
                       opp.short_description ||
                       opp.about ||
                       'Opportunity from Unstop';
    
    // Extract company/organizer - Unstop uses organisation object
    const company = (opp.organisation && opp.organisation.name) ||
                   opp.organizer_name || 
                   opp.company_name || 
                   opp.sponsor || 
                   opp.organization ||
                   opp.company ||
                   opp.host_name ||
                   'Company';
    
    // Extract location - Unstop uses region field
    const location = opp.region ||
                    opp.location || 
                    opp.event_location || 
                    opp.venue ||
                    (opp.is_virtual || opp.is_online ? 'Online' : 'Not specified');
    
    // Extract deadline - try multiple date fields, including registration requirements
    const deadline = (opp.regnRequirements && opp.regnRequirements.end_regn_dt) ||
                    opp.registration_deadline ||
                    opp.deadline || 
                    opp.submission_deadline || 
                    opp.end_date ||
                    opp.end_time ||
                    opp.closing_date ||
                    null;

    // Extract additional details
    const requirements = [];
    if (opp.eligibility) {
      if (Array.isArray(opp.eligibility)) {
        requirements.push(...opp.eligibility);
      } else {
        requirements.push(opp.eligibility);
      }
    }
    if (opp.requirements) {
      if (Array.isArray(opp.requirements)) {
        requirements.push(...opp.requirements);
      } else {
        requirements.push(opp.requirements);
      }
    }

    // Extract prize information if available
    let fullDescription = description.substring(0, 5000);
    if (opp.prize_pool || opp.prize_amount || opp.total_prize) {
      const prizeInfo = `Prize Pool: ${opp.prize_pool || opp.prize_amount || opp.total_prize}`;
      fullDescription += `\n\n${prizeInfo}`;
    }
    if (opp.rewards || opp.winners_reward) {
      fullDescription += `\n\nRewards: ${opp.rewards || opp.winners_reward}`;
    }

    return {
      title: title.substring(0, 200),
      url: url,
      description: fullDescription,
      summary: description.substring(0, 500),
      type: type,
      company: company,
      location: location,
      remote: opp.is_virtual || opp.is_online || opp.is_remote ||
             location.toLowerCase().includes('online') ||
             location.toLowerCase().includes('remote') ||
             location.toLowerCase().includes('virtual'),
      source: 'unstop',
      domain: this.classifyDomain(title + ' ' + description),
      deadline: deadline ? new Date(deadline) : null,
      requirements: requirements.length > 0 ? requirements : undefined,
      salary: opp.stipend || opp.compensation || undefined,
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
   * Normalize opportunity data to Opportunity schema
   */
  async normalize(opportunity) {
    return {
      title: opportunity.title,
      description: opportunity.description,
      summary: opportunity.summary,
      type: opportunity.type,
      company: opportunity.company,
      location: opportunity.location,
      remote: opportunity.remote,
      source: this.source,
      domain: opportunity.domain || 'software-engineering',
      url: opportunity.url,
      deadline: opportunity.deadline || null,
      requirements: opportunity.requirements,
      createdAt: opportunity.createdAt || new Date(),
      updatedAt: new Date(),
    };
  }
}

