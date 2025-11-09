import cron from 'node-cron';
import ScraperManager from '../scrapers/index.js';
import ScrapingLog from '../models/ScrapingLog.js';

let isRunning = false;

/**
 * Check for consecutive scraper failures and alert if ≥3
 */
async function checkAndAlertFailures() {
  try {
    const sources = ['devpost', 'internshala', 'remoteok', 'unstop', 'google', 'microsoft'];
    
    for (const source of sources) {
      // Get last 3 runs for this source
      const recentLogs = await ScrapingLog.find({ source })
        .sort({ timestamp: -1 })
        .limit(3)
        .lean();
      
      // Check if last 3 runs all failed
      if (recentLogs.length >= 3) {
        const allFailed = recentLogs.every(log => log.status === 'failure');
        
        if (allFailed) {
          const errorMessages = recentLogs
            .map(log => log.errorMessage)
            .filter(msg => msg)
            .join('; ');
          
          console.error(`🚨 ALERT: ${source} scraper has failed 3 consecutive times!`);
          console.error(`   Last errors: ${errorMessages || 'No error messages'}`);
          
          // Log structured alert
          console.error(JSON.stringify({
            level: 'error',
            type: 'scraper_alert',
            source,
            consecutiveFailures: 3,
            message: `Scraper ${source} has failed 3 consecutive times`,
            errors: recentLogs.map(log => ({
              timestamp: log.timestamp,
              error: log.errorMessage,
            })),
            timestamp: new Date().toISOString(),
          }));
          
          // Send email alert to admin
          try {
            const adminEmail = process.env.ADMIN_EMAIL;
            if (adminEmail) {
              const { queueEmail } = await import('../services/emailQueue.js');
              await queueEmail('scraper-alert', adminEmail, {
                source,
                errors: recentLogs.map(log => ({
                  timestamp: log.timestamp?.toISOString() || new Date().toISOString(),
                  error: log.errorMessage || 'Unknown error',
                })),
              });
              console.log(`   📧 Alert email queued for ${adminEmail}`);
            }
          } catch (emailError) {
            console.error(`   ⚠️ Failed to queue alert email: ${emailError.message}`);
          }
        }
      }
    }
  } catch (error) {
    console.error('Error checking scraper failures:', error.message);
  }
}

/**
 * Initialize and schedule scraper CRON jobs
 */
export function initScrapers() {
  const manager = new ScraperManager();

  console.log('⏰ Scheduling scraper jobs...\n');

  // Run all scrapers daily at 2 AM UTC
  // Format: minute hour day month dayOfWeek
  const cronSchedule = '0 2 * * *';

  cron.schedule(cronSchedule, async () => {
    if (isRunning) {
      console.log(
        '⚠️  Scraper already running, skipping this iteration...'
      );
      return;
    }

    isRunning = true;
    try {
      console.log('[CRON] Starting daily scraper job at', new Date().toISOString());
      await manager.runAll();
      console.log('[CRON] Daily scraper job completed successfully');
      
      // Check for consecutive failures after each run
      await checkAndAlertFailures();
    } catch (error) {
      console.error('[CRON] Daily scraper job failed:', error.message);
      await checkAndAlertFailures();
    } finally {
      isRunning = false;
    }
  });

  console.log(`✅ Scraper jobs scheduled for: ${cronSchedule} (UTC)`);
  console.log('   Next run: 2:00 AM UTC tomorrow\n');

  return manager;
}

/**
 * Get scraper status (for API endpoint)
 */
export function getScraperStatus() {
  return {
    isRunning,
    lastRun: new Date(),
    nextRun: 'Daily at 2:00 AM UTC',
  };
}

/**
 * Run scrapers immediately (for manual trigger)
 */
export async function runScrapersManually() {
  if (isRunning) {
    return {
      status: 'running',
      message: 'Scraper is already running',
    };
  }

  isRunning = true;
  const manager = new ScraperManager();

  try {
    const results = await manager.runAll();
    return {
      status: 'completed',
      results,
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