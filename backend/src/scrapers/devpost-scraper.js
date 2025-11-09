import { load } from 'cheerio';
import { BaseScraper } from './base-scraper.js';

/**
 * Devpost Hackathon Scraper
 * Scrapes upcoming hackathons from devpost.com
 */
export class DevpostScraper extends BaseScraper {
  constructor() {
    super('Devpost Scraper', 'devpost');
    this.baseUrl = 'https://devpost.com/hackathons';
    this.apiUrl = 'https://devpost.com/api/hackathons';
  }

  /**
   * Fetch hackathons from Devpost
   * Uses the JSON API endpoint first, falls back to HTML scraping if needed
   */
  async fetch() {
    const hackathons = [];

    // Try API endpoint first (much more reliable)
    try {
      console.log(`  📄 Fetching from Devpost API: ${this.apiUrl}...`);
      
      // Use fetchWithRetry with expectJson=true to get JSON response
      const apiResponse = await this.fetchWithRetry(this.apiUrl, 3, 1000, true);
      
      // Handle different API response formats
      let hackathonsArray = [];
      if (Array.isArray(apiResponse)) {
        hackathonsArray = apiResponse;
      } else if (apiResponse && Array.isArray(apiResponse.hackathons)) {
        hackathonsArray = apiResponse.hackathons;
      } else if (apiResponse && Array.isArray(apiResponse.data)) {
        hackathonsArray = apiResponse.data;
      } else if (apiResponse && typeof apiResponse === 'object') {
        // Try to extract from object structure
        hackathonsArray = Object.values(apiResponse).filter(item => 
          item && typeof item === 'object' && (item.title || item.name || item.url)
        );
      }

      if (Array.isArray(hackathonsArray) && hackathonsArray.length > 0) {
        console.log(`    ✓ Retrieved ${hackathonsArray.length} hackathons from API`);

        // Process API hackathons
        for (const hackathon of hackathonsArray) {
          try {
            // Extract hackathon data from API response
            const title = hackathon.title || hackathon.name || '';
            let url = hackathon.url || hackathon.permalink || '';
            
            // Build URL if only slug/path provided
            if (url && !url.startsWith('http')) {
              url = `https://devpost.com${url.startsWith('/') ? url : '/' + url}`;
            }
            
            // Skip if missing essential fields
            if (!title || !url) continue;

            // Extract other fields - get full description from API
            let description = hackathon.description || 
                               hackathon.tagline || 
                               hackathon.blurb || 
                               hackathon.short_description ||
                               hackathon.overview ||
                               'Hackathon opportunity';
            
            // Get longer description if available
            if (hackathon.full_description || hackathon.detailed_description) {
              description = hackathon.full_description || hackathon.detailed_description;
            }
            
            const location = hackathon.location || 
                           hackathon.event_location ||
                           (hackathon.is_virtual ? 'Online' : 'Not specified');
            
            // Extract deadline - try multiple date fields
            let deadline = hackathon.submission_period_end_date || 
                           hackathon.deadline || 
                           hackathon.end_time ||
                           hackathon.submission_deadline ||
                           hackathon.registration_deadline ||
                           hackathon.event_end_date ||
                           null;

            // Extract prize information if available
            const prizeInfo = hackathon.total_prize_amount || 
                            hackathon.prize_pool ||
                            hackathon.prizes ? 
                            `Prizes: ${hackathon.prizes}` : 
                            null;
            
            // Build full description with additional details
            let fullDescription = description;
            if (prizeInfo) {
              fullDescription += `\n\n${prizeInfo}`;
            }
            if (hackathon.theme) {
              fullDescription += `\n\nTheme: ${hackathon.theme}`;
            }
            if (hackathon.time_period) {
              fullDescription += `\n\n${hackathon.time_period}`;
            }

            // Extract requirements/eligibility
            const requirements = [];
            if (hackathon.eligibility) requirements.push(hackathon.eligibility);
            if (hackathon.requirements) {
              if (Array.isArray(hackathon.requirements)) {
                requirements.push(...hackathon.requirements);
              } else {
                requirements.push(hackathon.requirements);
              }
            }

            hackathons.push({
              title: title.substring(0, 200),
              url: url,
              description: fullDescription.substring(0, 5000), // Allow longer descriptions
              summary: description.substring(0, 500), // Short summary for cards
              type: 'hackathon',
              company: hackathon.organization_name || 
                      hackathon.host_name ||
                      hackathon.sponsor ||
                      'Devpost',
              location: location,
              remote: hackathon.is_virtual || 
                     hackathon.is_online ||
                     location.toLowerCase().includes('online') ||
                     location.toLowerCase().includes('remote'),
              source: 'devpost',
              domain: this.classifyDomain(title + ' ' + description),
              deadline: deadline ? new Date(deadline) : null,
              requirements: requirements.length > 0 ? requirements : undefined,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          } catch (error) {
            console.error(`    ⚠️ Error processing hackathon: ${error.message}`);
          }
        }

        if (hackathons.length > 0) {
          console.log(`  ✅ Successfully fetched ${hackathons.length} hackathons from API`);
          this.results.details.pagesProcessed = 1;
          return hackathons;
        }
      } else {
        console.log(`    ⚠️ API returned invalid format, falling back to HTML scraping...`);
      }
    } catch (error) {
      console.log(`    ⚠️ API fetch failed: ${error.message}, falling back to HTML scraping...`);
    }

    // Fallback to HTML scraping if API fails
    console.log(`  📄 Falling back to HTML scraping...`);
    let page = 1;
    const maxPages = 3; // Limit to 3 pages to avoid overload

    while (page <= maxPages) {
      try {
        // Try different URL formats
        let url;
        if (page === 1) {
          // Try multiple URL patterns for first page
          url = `${this.baseUrl}?challenge_type=all&status[]=upcoming`;
        } else {
          url = `${this.baseUrl}?filter=upcoming&page=${page}`;
        }
        console.log(`  📄 Fetching page ${page}... (${url})`);

        const html = await this.fetchWithRetry(url);
        const $ = load(html);

        // Debug: Check if we got valid HTML
        const pageTitle = $('title').text() || '';
        const bodyText = $('body').text().substring(0, 200);
        console.log(`    Page title: ${pageTitle.substring(0, 50)}`);
        
        // Debug: Check what links we have
        const allLinks = $('a[href]');
        const hackathonLinks = $('a[href*="/hackathons/"], a[href*="/software/"]');
        const challengeLinks = $('a[href*="challenge"]');
        console.log(`    Total links on page: ${allLinks.length}`);
        console.log(`    Links with /hackathons/ or /software/: ${hackathonLinks.length}`);
        console.log(`    Links with "challenge": ${challengeLinks.length}`);
        
        const pageHackathons = [];

        // Try multiple selector strategies for Devpost
        // Strategy 1: Look for hackathon card containers
        const cardSelectors = [
          '.challenge-tile',
          '.hackathon-tile',
          '[data-portal-id]',
          'article.challenge-card',
          'article',
          '.gallery-item',
          '.challenge-card',
          '[class*="challenge"]',
          '[class*="hackathon"]',
          '.software-challenge',
          '[data-role="challenge"]',
          'div[data-challenge-id]',
          '.challenge',
        ];

        let foundCards = false;

        for (const selector of cardSelectors) {
          const $cards = $(selector);
          if ($cards.length > 0) {
            foundCards = true;
            console.log(`    Using selector: ${selector} (found ${$cards.length} items)`);

            $cards.each((i, el) => {
              try {
                const $card = $(el);

                // Extract title - try multiple ways
                let title = '';
                const titleSelectors = [
                  'h2 a', 'h2', 'h3 a', 'h3', 
                  '[class*="title"]', 
                  'a[class*="title"]',
                  '.title',
                  'h2.title-link',
                ];

                for (const titleSel of titleSelectors) {
                  const $title = $card.find(titleSel).first();
                  if ($title.length) {
                    title = $title.text().trim() || $title.attr('title') || '';
                    if (title) break;
                  }
                }

                // Extract URL
                let url = '';
                const $link = $card.find('a').first();
                if ($link.length) {
                  url = $link.attr('href') || '';
                }

                if (!title || !url) {
                  // Try to get from data attributes or other sources
                  title = title || $card.attr('data-title') || $card.find('[title]').attr('title') || '';
                  url = url || $card.attr('data-url') || $card.find('a').attr('href') || '';
                }

                if (!title || !url) return; // Skip this iteration in .each() callback

                // Clean up URL
                const fullUrl = url.startsWith('http')
                  ? url
                  : `https://devpost.com${url}`;

                // Extract description
                let description = '';
                const descSelectors = [
                  '[class*="description"]',
                  '.sub-title',
                  'p',
                  '.blurb',
                ];
                for (const descSel of descSelectors) {
                  const $desc = $card.find(descSel).first();
                  if ($desc.length) {
                    description = $desc.text().trim();
                    if (description && description.length > 20) break;
                  }
                }
                description = description || 'Hackathon opportunity';

                // Extract location
                let location = 'Online';
                const locationText = $card.text();
                if (locationText.includes('Remote') || locationText.includes('Online')) {
                  location = 'Online';
                } else {
                  const locationMatch = locationText.match(/([A-Z][a-z]+(?:,\s*[A-Z][a-z]+)?)/);
                  if (locationMatch) {
                    location = locationMatch[1];
                  }
                }

                const hackathon = {
                  title: title.substring(0, 200),
                  url: fullUrl,
                  description: description.substring(0, 1000),
                  type: 'hackathon',
                  company: 'Devpost',
                  location: location,
                  remote: location === 'Online' || locationText.includes('Remote'),
                  source: 'devpost',
                  domain: 'software-engineering',
                };

                // Try to extract deadline if visible
                const dateText = $card.find('[class*="date"], .deadline, time').text() || 
                               $card.find('[datetime]').attr('datetime') || '';
                if (dateText) {
                  try {
                    const deadline = new Date(dateText);
                    if (!isNaN(deadline.getTime()) && deadline > new Date()) {
                      hackathon.deadline = deadline;
                    }
                  } catch (e) {
                    // Ignore date parsing errors
                  }
                }

                pageHackathons.push(hackathon);
              } catch (error) {
                console.error(`    ⚠️ Error parsing hackathon card: ${error.message}`);
              }
            });

            break; // Found cards with this selector, stop trying others
          }
        }

        if (!foundCards) {
          console.log(`    ⚠️ No hackathon cards found with standard selectors, trying fallback...`);
          
          // Fallback 1: Try to find any links that might be hackathons
          const hackathonLinks = $('a[href*="/hackathons/"], a[href*="/software/"]');
          console.log(`    Found ${hackathonLinks.length} potential hackathon links`);
          
          hackathonLinks.each((i, el) => {
            try {
              const $link = $(el);
              let title = $link.text().trim() || $link.attr('title') || $link.attr('aria-label') || '';
              const url = $link.attr('href') || '';
              
              // Skip if title is too short or missing, or if URL doesn't look like a hackathon
              if (!title || title.length < 3 || !url) return;
              
              // Skip common navigation/UI links
              if (title.toLowerCase().includes('learn more') || 
                  title.toLowerCase().includes('view') ||
                  title.toLowerCase().includes('read more') ||
                  url.includes('#') ||
                  url.includes('javascript:')) return;
              
              // Try to get title from parent elements if link text is short
              if (title.length < 10) {
                const $parent = $link.closest('article, div, li, section');
                const parentTitle = $parent.find('h1, h2, h3, h4').first().text().trim();
                if (parentTitle && parentTitle.length > title.length) {
                  title = parentTitle;
                }
              }
              
              if (title.length >= 5 && (url.includes('/hackathons/') || url.includes('/software/'))) {
                const fullUrl = url.startsWith('http') ? url : `https://devpost.com${url}`;
                pageHackathons.push({
                  title: title.substring(0, 200),
                  url: fullUrl,
                  description: 'Hackathon opportunity',
                  type: 'hackathon',
                  company: 'Devpost',
                  location: 'Online',
                  remote: true,
                  source: 'devpost',
                  domain: 'software-engineering',
                });
              }
            } catch (err) {
              // Skip errors
            }
          });
          
          // Fallback 2: Look for any div/article with hackathon-related text
          if (pageHackathons.length === 0) {
            console.log(`    Trying last-resort fallback: searching for hackathon-related content...`);
            $('div, article, section').each((i, el) => {
              try {
                const $elem = $(el);
                const text = $elem.text().toLowerCase();
                const hasLink = $elem.find('a[href*="/hackathons/"], a[href*="/software/"]').length > 0;
                
                if ((text.includes('hackathon') || text.includes('challenge')) && hasLink) {
                  const $link = $elem.find('a[href*="/hackathons/"], a[href*="/software/"]').first();
                  const title = $elem.find('h1, h2, h3, h4').first().text().trim() || 
                                $link.text().trim() || 
                                text.substring(0, 100);
                  const url = $link.attr('href') || '';
                  
                  if (title.length >= 10 && url) {
                    const fullUrl = url.startsWith('http') ? url : `https://devpost.com${url}`;
                    pageHackathons.push({
                      title: title.substring(0, 200),
                      url: fullUrl,
                      description: 'Hackathon opportunity',
                      type: 'hackathon',
                      company: 'Devpost',
                      location: 'Online',
                      remote: true,
                      source: 'devpost',
                      domain: 'software-engineering',
                    });
                    return false; // break
                  }
                }
              } catch (err) {
                // Continue
              }
            });
          }
        }

        hackathons.push(...pageHackathons);
        this.results.details.pagesProcessed++;

        console.log(`    ✓ Found ${pageHackathons.length} hackathons on page ${page}`);

        // If few results, might be last page
        if (pageHackathons.length < 5) break;

        page++;
        await this.sleep(this.rateLimit);
      } catch (error) {
        console.error(`  ❌ Error fetching page ${page}: ${error.message}`);
        if (page === 1) throw error; // Fail if first page fails
        break;
      }
    }

    if (hackathons.length === 0) {
      throw new Error('No hackathons found - page structure may have changed');
    }

    return hackathons;
  }

  /**
   * Classify hackathon domain based on title and description
   */
  classifyDomain(text) {
    const textLower = text.toLowerCase();
    
    if (textLower.includes('data') || textLower.includes('analytics')) return 'data-science';
    if (textLower.includes('ml') || textLower.includes('machine learning') || textLower.includes('ai') || textLower.includes('artificial intelligence')) return 'machine-learning';
    if (textLower.includes('product')) return 'product';
    if (textLower.includes('design') || textLower.includes('ui') || textLower.includes('ux')) return 'design';
    if (textLower.includes('marketing')) return 'marketing';
    if (textLower.includes('sales')) return 'sales';
    if (textLower.includes('finance') || textLower.includes('fintech')) return 'finance';
    
    return 'software-engineering';
  }

  /**
   * Normalize hackathon data to Opportunity schema
   */
  async normalize(hackathon) {
    return {
      title: hackathon.title,
      description: hackathon.description || 'Hackathon opportunity from Devpost',
      summary: hackathon.summary,
      type: hackathon.type,
      company: hackathon.company,
      location: hackathon.location,
      remote: hackathon.remote,
      source: this.source,
      domain: hackathon.domain || 'software-engineering',
      url: hackathon.url,
      deadline: hackathon.deadline || null,
      requirements: hackathon.requirements,
      createdAt: hackathon.createdAt || new Date(),
      updatedAt: new Date(),
    };
  }
}