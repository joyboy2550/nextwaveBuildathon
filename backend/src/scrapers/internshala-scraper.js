import { load } from 'cheerio';
import { BaseScraper } from './base-scraper.js';

/**
 * Internshala Internship Scraper
 * Scrapes internships from internshala.com (India-focused)
 */
export class InternshalaScraper extends BaseScraper {
  constructor() {
    super('Internshala Scraper', 'internshala');
    this.baseUrl = 'https://internshala.com/internships';
  }

  /**
   * Fetch internships from Internshala
   */
  async fetch() {
    const internships = [];
    let page = 1;
    const maxPages = 3; // Limit to 3 pages

    while (page <= maxPages) {
      try {
        const url = page === 1 ? this.baseUrl : `${this.baseUrl}?page=${page}`;
        console.log(`  📄 Fetching page ${page}...`);

        const html = await this.fetchWithRetry(url);
        const $ = load(html);

        const pageInternships = [];

        // Try multiple selector strategies for Internshala
        const containerSelectors = [
          '.individual_internship',
          '.internship-list',
          '[class*="internship"]',
          '.internship_item',
          'article',
        ];

        let foundItems = false;

        for (const containerSel of containerSelectors) {
          const $containers = $(containerSel);
          if ($containers.length > 0) {
            foundItems = true;
            console.log(`    Using selector: ${containerSel} (found ${$containers.length} items)`);

            $containers.each((i, el) => {
              try {
                const $item = $(el);

                // Extract title - try multiple selectors
                let title = '';
                const titleSelectors = [
                  '.job_title',
                  '.internship-title',
                  'h3',
                  'h2',
                  '.title',
                  'a[title]',
                  '[class*="title"]',
                ];

                for (const titleSel of titleSelectors) {
                  const $title = $item.find(titleSel).first();
                  if ($title.length) {
                    title = $title.text().trim() || $title.attr('title') || $title.attr('data-title') || '';
                    if (title) break;
                  }
                }

                // Extract company
                let company = '';
                const companySelectors = [
                  '.company_name',
                  '.company_header',
                  '.company-name',
                  '[class*="company"]',
                ];

                for (const companySel of companySelectors) {
                  const $comp = $item.find(companySel).first();
                  if ($comp.length) {
                    company = $comp.text().trim();
                    if (company) break;
                  }
                }

                // Extract location
                let location = 'India';
                const locationSelectors = [
                  '.location_link',
                  '.location',
                  '[class*="location"]',
                ];

                for (const locSel of locationSelectors) {
                  const $loc = $item.find(locSel).first();
                  if ($loc.length) {
                    location = $loc.text().trim();
                    if (location) break;
                  }
                }

                // Extract URL
                let url = '';
                const $link = $item.find('a').first();
                if ($link.length) {
                  url = $link.attr('href') || '';
                }
                url = url || $item.attr('data-url') || $item.find('[href*="/internship/"]').attr('href') || '';

                if (!title || !url) {
                  // Try one more time with different approach
                  if (!title) {
                    title = $item.find('h2, h3, h4').first().text().trim() || 
                           $item.find('[title]').attr('title') || '';
                  }
                  if (!url) {
                    url = $item.find('a[href*="internship"]').attr('href') || '';
                  }
                }

                if (!title || !url) return;

                const fullUrl = url.startsWith('http')
                  ? url
                  : `https://internshala.com${url}`;

                // Extract salary/stipend
                let salary = 'Not specified';
                const salarySelectors = [
                  '.stipend',
                  '.salary',
                  '[class*="stipend"]',
                  '[class*="salary"]',
                ];

                for (const salSel of salarySelectors) {
                  const $sal = $item.find(salSel).first();
                  if ($sal.length) {
                    salary = $sal.text().trim();
                    if (salary) break;
                  }
                }

                // Extract duration
                let duration = '';
                const durationSelectors = [
                  '.duration',
                  '[class*="duration"]',
                ];

                for (const durSel of durationSelectors) {
                  const $dur = $item.find(durSel).first();
                  if ($dur.length) {
                    duration = $dur.text().trim();
                    if (duration) break;
                  }
                }

                const internship = {
                  title: title.substring(0, 200),
                  url: fullUrl,
                  description: `${company || 'Company'} - ${location}. ${duration || ''}`.trim(),
                  type: 'internship',
                  company: company || 'Company',
                  location: location || 'India',
                  salary: salary,
                  remote: location.toLowerCase().includes('remote') ||
                    location.toLowerCase().includes('work from home') ||
                    location.toLowerCase().includes('wfh'),
                  source: 'internshala',
                  domain: this.classifyDomain(title),
                };

                // Extract deadline if available
                const deadlineText = $item
                  .find('.deadline, .apply_button')
                  .attr('data-deadline') ||
                  $item.find('[class*="deadline"]').text() ||
                  $item.find('time').attr('datetime') || '';

                if (deadlineText) {
                  try {
                    const deadline = new Date(deadlineText);
                    if (!isNaN(deadline.getTime()) && deadline > new Date()) {
                      internship.deadline = deadline;
                    }
                  } catch (e) {
                    // Ignore date parsing errors
                  }
                }

                pageInternships.push(internship);
              } catch (error) {
                console.error(`    ⚠️ Error parsing internship: ${error.message}`);
              }
            });

            break; // Found items with this selector
          }
        }

        if (!foundItems) {
          console.log(`    ⚠️ No internship containers found, trying fallback...`);
          // Fallback: look for links to internships
          $('a[href*="/internship/"]').each((i, el) => {
            const $link = $(el);
            const title = $link.text().trim() || $link.attr('title') || '';
            const url = $link.attr('href') || '';
            if (title && url && title.length > 5) {
              pageInternships.push({
                title: title.substring(0, 200),
                url: url.startsWith('http') ? url : `https://internshala.com${url}`,
                description: 'Internship opportunity',
                type: 'internship',
                company: 'Company',
                location: 'India',
                salary: 'Not specified',
                remote: false,
                source: 'internshala',
                domain: this.classifyDomain(title),
              });
            }
          });
        }

        internships.push(...pageInternships);
        this.results.details.pagesProcessed++;

        console.log(`    ✓ Found ${pageInternships.length} internships on page ${page}`);

        if (pageInternships.length < 5) break;

        page++;
        await this.sleep(this.rateLimit);
      } catch (error) {
        console.error(`  ❌ Error fetching page ${page}: ${error.message}`);
        if (page === 1) throw error;
        break;
      }
    }

    if (internships.length === 0) {
      throw new Error(
        'No internships found - page structure may have changed'
      );
    }

    return internships;
  }

  /**
   * Classify internship domain based on title
   */
  classifyDomain(title) {
    const titleLower = title.toLowerCase();

    if (titleLower.includes('data'))
      return 'data-science';
    if (titleLower.includes('ml') || titleLower.includes('machine learning'))
      return 'machine-learning';
    if (titleLower.includes('product'))
      return 'product';
    if (titleLower.includes('design'))
      return 'design';
    if (titleLower.includes('marketing'))
      return 'marketing';
    if (titleLower.includes('sales'))
      return 'sales';
    if (titleLower.includes('finance'))
      return 'finance';

    return 'software-engineering';
  }

  /**
   * Normalize internship data to Opportunity schema
   */
  async normalize(internship) {
    return {
      title: internship.title,
      description: internship.description,
      type: internship.type,
      company: internship.company,
      location: internship.location,
      remote: internship.remote,
      source: this.source,
      domain: internship.domain,
      salary: internship.salary,
      url: internship.url,
      deadline: internship.deadline || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}