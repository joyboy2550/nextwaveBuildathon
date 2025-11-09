/**
 * Scraper Queue Service
 * 
 * Manages queueing of discovered URLs for scraping
 * Integrates discovery service with scraper system
 */

import discoveryService from './discoveryService.js';
import ScraperManager from '../scrapers/index.js';

/**
 * Process queued URLs from discovery service
 * This will attempt to scrape URLs that were discovered but not yet scraped
 */
export async function processQueuedUrls(batchSize = 50) {
  if (!discoveryService.enabled) {
    console.log('⚠️  Discovery service disabled, skipping queue processing');
    return {
      processed: 0,
      scraped: 0,
      failed: 0,
    };
  }

  console.log('\n🔄 Processing queued URLs from discovery...\n');

  const results = {
    processed: 0,
    scraped: 0,
    failed: 0,
  };

  try {
    // Get queued URLs
    const queuedUrls = await discoveryService.getQueuedUrls(batchSize);

    if (queuedUrls.length === 0) {
      console.log('  ℹ️  No URLs queued for scraping');
      return results;
    }

    console.log(`  📋 Found ${queuedUrls.length} queued URLs\n`);

    const scraperManager = new ScraperManager();

    // Group URLs by source for batch processing
    const urlsBySource = {};
    for (const item of queuedUrls) {
      if (!urlsBySource[item.source]) {
        urlsBySource[item.source] = [];
      }
      urlsBySource[item.source].push(item);
    }

    // Process each source
    for (const [source, urls] of Object.entries(urlsBySource)) {
      console.log(`  🔍 Processing ${urls.length} URLs from ${source}...`);

      try {
        // Try to run the scraper for this source
        // The scraper will naturally pick up new opportunities
        const scraperResult = await scraperManager.runByName(source);

        if (scraperResult.success) {
          // Import Opportunity model
          const Opportunity = (await import('../models/Opportunity.js')).default;
          
          // Mark discovered URLs as scraped if they match opportunities
          for (const urlItem of urls) {
            // Check if an opportunity was created for this URL
            const opportunity = await Opportunity.findOne({ url: urlItem.url }).lean();

            if (opportunity) {
              await discoveryService.markAsScraped(urlItem.serpResultId, opportunity._id);
              results.scraped++;
            } else {
              // URL might be scraped but didn't match exactly, mark as processed anyway
              await discoveryService.markAsFailed(urlItem.serpResultId, 'URL not found in scraped results (may be duplicate or invalid)');
              results.failed++;
            }
            results.processed++;
          }
          
          // Also check for any other queued URLs that might have been scraped
          // by checking all queued items after scraper completes
          const allQueuedUrls = await discoveryService.getQueuedUrls(1000);
          for (const queuedItem of allQueuedUrls) {
            if (urls.find(u => u.serpResultId.toString() === queuedItem.serpResultId.toString())) {
              continue; // Already processed
            }
            const opportunity = await Opportunity.findOne({ url: queuedItem.url }).lean();
            if (opportunity) {
              await discoveryService.markAsScraped(queuedItem.serpResultId, opportunity._id);
            }
          }
        } else {
          // Scraper failed, mark URLs as failed
          for (const urlItem of urls) {
            await discoveryService.markAsFailed(urlItem.serpResultId, scraperResult.errorMessage || 'Scraper failed');
            results.failed++;
            results.processed++;
          }
        }

      } catch (error) {
        console.error(`  ❌ Error processing ${source}: ${error.message}`);
        for (const urlItem of urls) {
          await discoveryService.markAsFailed(urlItem.serpResultId, error.message);
          results.failed++;
          results.processed++;
        }
      }
    }

    console.log(`\n  ✅ Queue processing completed:`);
    console.log(`     - Processed: ${results.processed}`);
    console.log(`     - Scraped: ${results.scraped}`);
    console.log(`     - Failed: ${results.failed}\n`);

  } catch (error) {
    console.error(`❌ Error processing queued URLs: ${error.message}`);
  }

  return results;
}

/**
 * Auto-process queued URLs periodically (called after discovery runs)
 */
export async function autoProcessQueue() {
  return await processQueuedUrls(100);
}

