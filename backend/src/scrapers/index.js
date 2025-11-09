import { DevpostScraper } from './devpost-scraper.js';
import { InternshalaScraper } from './internshala-scraper.js';
import { RemoteOKScraper } from './remoteok-scraper.js';
import { UnstopScraper } from './unstop-scraper.js';
import { GoogleJobsScraper } from './google-jobs-scraper.js';
import { MicrosoftJobsScraper } from './microsoft-jobs-scraper.js';

/**
 * Scraper Manager
 * Coordinates and runs all available scrapers
 */
export class ScraperManager {
  constructor() {
    this.scrapers = [
      new DevpostScraper(),
      new InternshalaScraper(),
      new RemoteOKScraper(),
      new UnstopScraper(),
      new GoogleJobsScraper(),
      new MicrosoftJobsScraper(),
    ];
  }

  /**
   * Run all scrapers sequentially
   */
  async runAll() {
    console.log('\n════════════════════════════════════════════');
    console.log('🔄 SCRAPER BATCH STARTED');
    console.log('════════════════════════════════════════════');

    const batchStartTime = Date.now();
    const results = [];

    for (const scraper of this.scrapers) {
      try {
        const result = await scraper.run();
        results.push(result);

        // Rate limiting between scrapers
        await new Promise((resolve) => setTimeout(resolve, 5000));
      } catch (error) {
        console.error(`Failed to run ${scraper.name}:`, error.message);
        results.push({
          success: false,
          totalScraped: 0,
          totalNew: 0,
          totalDuplicates: 0,
          totalErrors: 0,
          errorMessage: error.message,
          durationMs: 0,
        });
      }
    }

    const batchDuration = Date.now() - batchStartTime;

    // Print summary
    this.printSummary(results, batchDuration);

    return results;
  }

  /**
   * Run a specific scraper by name
   */
  async runByName(scraperName) {
    const scraper = this.scrapers.find(
      (s) => s.source === scraperName || s.name.includes(scraperName)
    );

    if (!scraper) {
      throw new Error(`Scraper not found: ${scraperName}`);
    }

    return await scraper.run();
  }

  /**
   * Print batch summary
   */
  printSummary(results, batchDuration) {
    let totalScraped = 0;
    let totalNew = 0;
    let totalDuplicates = 0;
    let totalErrors = 0;
    let successCount = 0;

    for (const result of results) {
      if (result.success) {
        successCount++;
        totalScraped += result.totalScraped || 0;
        totalNew += result.totalNew || 0;
        totalDuplicates += result.totalDuplicates || 0;
        totalErrors += result.totalErrors || 0;
      }
    }

    console.log('\n════════════════════════════════════════════');
    console.log('📊 BATCH SUMMARY');
    console.log('════════════════════════════════════════════');
    console.log(`✅ Successful scrapers: ${successCount}/${results.length}`);
    console.log(`📦 Total scraped: ${totalScraped}`);
    console.log(`✨ New opportunities: ${totalNew}`);
    console.log(`🔄 Duplicates found: ${totalDuplicates}`);
    console.log(`⚠️  Total errors: ${totalErrors}`);
    console.log(`⏱️  Total duration: ${(batchDuration / 1000).toFixed(2)}s`);
    console.log('════════════════════════════════════════════\n');
  }
}

export default ScraperManager;