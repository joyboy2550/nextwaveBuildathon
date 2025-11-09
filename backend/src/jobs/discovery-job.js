/**
 * Discovery Job Scheduler
 * 
 * Schedules periodic discovery runs using SerpApi to find new opportunity URLs
 */

import cron from 'node-cron';
import discoveryService from '../services/discoveryService.js';
import ScrapingLog from '../models/ScrapingLog.js';

let isRunning = false;

/**
 * Initialize and schedule discovery CRON jobs
 */
export function initDiscovery() {
  if (!discoveryService.enabled) {
    console.log('ℹ️  Discovery service disabled (SERPAPI_API_KEY not configured)');
    return;
  }

  console.log('⏰ Scheduling discovery jobs...\n');

  // Run discovery daily at 1 AM UTC (before scrapers run at 2 AM)
  // This ensures new URLs are discovered before scraping begins
  const cronSchedule = '0 1 * * *';

  cron.schedule(cronSchedule, async () => {
    if (isRunning) {
      console.log('[CRON] Discovery already running, skipping...');
      return;
    }

    isRunning = true;
    try {
      console.log('[CRON] Starting daily discovery job at', new Date().toISOString());
      const discoveryResult = await discoveryService.runDiscovery();
      
      // After discovery, process queued URLs
      if (discoveryResult.totalQueued > 0) {
        console.log('[CRON] Processing queued URLs from discovery...');
        await autoProcessQueue();
      }
      
      console.log('[CRON] Daily discovery job completed successfully');
    } catch (error) {
      console.error('[CRON] Daily discovery job failed:', error.message);
      
      // Log error
      await ScrapingLog.create({
        source: 'discovery',
        status: 'failure',
        totalScraped: 0,
        totalNew: 0,
        errorMessage: error.message,
        durationMs: 0,
      });
    } finally {
      isRunning = false;
    }
  });

  console.log(`✅ Discovery jobs scheduled for: ${cronSchedule} (UTC)`);
  console.log('   Next run: 1:00 AM UTC tomorrow\n');
}

/**
 * Get discovery status
 */
export function getDiscoveryStatus() {
  return {
    enabled: discoveryService.enabled,
    isRunning,
    lastRun: new Date(),
    nextRun: 'Daily at 1:00 AM UTC',
  };
}

/**
 * Run discovery manually
 */
export async function runDiscoveryManually() {
  if (!discoveryService.enabled) {
    return {
      status: 'disabled',
      message: 'Discovery service is disabled (SERPAPI_API_KEY not configured)',
    };
  }

  if (isRunning) {
    return {
      status: 'running',
      message: 'Discovery is already running',
    };
  }

  isRunning = true;
  try {
    const result = await discoveryService.runDiscovery();
    return {
      status: 'completed',
      result,
    };
  } catch (error) {
    return {
      status: 'error',
      error: error.message,
    };
  } finally {
    isRunning = false;
  }
}

